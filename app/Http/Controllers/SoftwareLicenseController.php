<?php

namespace App\Http\Controllers;

use App\Models\Device;
use App\Models\Employee;
use App\Models\SoftwareLicense;
use App\Models\SoftwareLicenseAssignment;
use App\Services\AuditLogService;
use App\Services\ItamTrackingService;
use App\Services\Sam\LicenseComplianceService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SoftwareLicenseController extends Controller
{
    public function index(Request $request, ItamTrackingService $itamService, LicenseComplianceService $complianceService): Response
    {
        $canViewFinancials = $request->user()?->canViewFinancials() ?? false;
        $canManageKeys = $request->user()?->isManager() ?? false;

        $query = SoftwareLicense::with(['activeAssignments.employee', 'activeAssignments.device:id,asset_tag,brand,model'])
            ->withCount('activeAssignments');

        if ($request->filled('search')) {
            $s = $request->input('search');
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                    ->orWhere('vendor', 'like', "%{$s}%")
                    ->orWhere('category', 'like', "%{$s}%");
            });
        }

        if ($request->filled('category')) {
            $query->where('category', $request->input('category'));
        }

        if ($request->filled('license_type')) {
            $query->where('license_type', $request->input('license_type'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('renewal_filter')) {
            $warningDays = (int) config('itam.warranty_warning_days', 60);
            $today = now()->toDateString();
            $warningCutoff = now()->addDays($warningDays)->toDateString();

            match ($request->input('renewal_filter')) {
                'needs_attention' => $query->where('status', '!=', 'cancelled')
                    ->whereNotNull('renewal_date')
                    ->whereDate('renewal_date', '<=', $warningCutoff),
                'expiring_soon' => $query->where('status', '!=', 'cancelled')
                    ->whereNotNull('renewal_date')
                    ->whereDate('renewal_date', '>=', $today)
                    ->whereDate('renewal_date', '<=', $warningCutoff),
                'expired' => $query->where('status', '!=', 'cancelled')
                    ->whereNotNull('renewal_date')
                    ->whereDate('renewal_date', '<', $today),
                'perpetual' => $query->where('status', '!=', 'cancelled')
                    ->whereNull('renewal_date'),
                default => null,
            };
        }

        $allowedSorts = ['name', 'renewal_date', 'utilization', 'annualized_cost'];
        $sort = (string) $request->input('sort', 'name');
        if (! in_array($sort, $allowedSorts, true) || (! $canViewFinancials && $sort === 'annualized_cost')) {
            $sort = 'name';
        }
        $direction = strtolower((string) $request->input('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        if ($sort === 'renewal_date') {
            $query->orderByRaw('CASE WHEN renewal_date IS NULL THEN 1 ELSE 0 END ASC')
                ->orderBy('renewal_date', $direction);
        } elseif ($sort === 'annualized_cost') {
            $query->orderByRaw("(total_seats * cost_per_seat * CASE WHEN billing_cycle = 'monthly' THEN 12 ELSE 1 END) {$direction}");
        } elseif ($sort === 'utilization') {
            $activeSeatsSubquery = '(SELECT COUNT(*) FROM software_license_assignments WHERE software_license_assignments.software_license_id = software_licenses.id AND software_license_assignments.revoked_at IS NULL)';
            $query->orderByRaw("(1.0 * {$activeSeatsSubquery} / CASE WHEN total_seats > 0 THEN total_seats ELSE 1 END) {$direction}");
        } else {
            $query->orderBy('name', $direction);
        }

        $licenses = $query->paginate(15)->withQueryString();

        $employees = Employee::select(['id', 'name', 'department'])->orderBy('name')->get();
        $devices = Device::where('status', '!=', 'retired')
            ->select(['id', 'asset_tag', 'brand', 'model', 'device_type', 'status'])
            ->orderBy('asset_tag')
            ->get();
        $summary = $itamService->getSoftwareLicenseSummary();
        $compliance = $complianceService->evaluateFleetCompliance();

        if (! $canViewFinancials) {
            $summary['annual_software_spend'] = null;
            $compliance['estimated_true_up_cost_php'] = null;
            $compliance['licenses'] = array_map(static function (array $row): array {
                $row['estimated_true_up_cost_php'] = null;

                return $row;
            }, $compliance['licenses']);
        }

        $licenses->through(function (SoftwareLicense $lic) use ($canViewFinancials, $canManageKeys): array {
            if ($canManageKeys) {
                $lic->makeVisible('license_key');
            }

            $arr = $lic->toArray();

            if (! $canViewFinancials) {
                $arr['cost_per_seat'] = null;
                $arr['annualized_cost'] = null;
            }

            return $arr;
        });

        return Inertia::render('Licenses/Index', [
            'licenses' => $licenses,
            'employees' => $employees,
            'devices' => $devices,
            'summary' => $summary,
            'compliance' => $compliance,
            'financials_restricted' => ! $canViewFinancials,
            'filters' => array_merge(
                $request->only(['search', 'category', 'license_type', 'status', 'renewal_filter']),
                ['sort' => $sort, 'direction' => $direction]
            ),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        Gate::authorize('create', SoftwareLicense::class);

        $validated = $this->validateLicensePayload($request);
        $license = SoftwareLicense::create($validated);

        return back()->with('success', "Software license '{$license->name}' registered successfully.");
    }

    public function update(Request $request, int $id): RedirectResponse
    {
        $license = SoftwareLicense::withCount('activeAssignments')->findOrFail($id);
        Gate::authorize('update', $license);

        $validated = $this->validateLicensePayload($request);

        if ($validated['total_seats'] < $license->active_assignments_count) {
            return back()->withErrors([
                'total_seats' => "Cannot reduce total seats below currently assigned seats ({$license->active_assignments_count}).",
            ]);
        }

        $license->update($validated);

        return back()->with('success', "Software license '{$license->name}' updated successfully.");
    }

    public function destroy(int $id): RedirectResponse
    {
        $license = SoftwareLicense::withCount('activeAssignments')->findOrFail($id);
        Gate::authorize('delete', $license);

        if ($license->active_assignments_count > 0) {
            return back()->with('error', "Cannot delete '{$license->name}': {$license->active_assignments_count} seats are still assigned.");
        }

        $name = $license->name;
        $license->delete();

        return back()->with('success', "Software license '{$name}' deleted.");
    }

    public function assignSeat(Request $request, int $id): RedirectResponse
    {
        $license = SoftwareLicense::findOrFail($id);
        Gate::authorize('assignSeat', $license);

        $isPerDevice = ($license->allocation_model ?: 'per_user') === 'per_device';

        $validated = $request->validate([
            'employee_id' => $isPerDevice ? ['nullable', 'exists:employees,id'] : ['required', 'exists:employees,id'],
            'device_id' => $isPerDevice ? ['required', 'exists:devices,id'] : ['nullable', 'exists:devices,id'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $error = null;
        $assignedLicense = null;
        $employee = null;
        $device = null;
        $assignment = null;

        DB::transaction(function () use ($id, $validated, $isPerDevice, &$error, &$assignedLicense, &$employee, &$device, &$assignment): void {
            $assignedLicense = SoftwareLicense::whereKey($id)->lockForUpdate()->firstOrFail();

            if ($assignedLicense->status !== 'active') {
                $error = "Cannot assign seats for '{$assignedLicense->name}' because its status is '{$assignedLicense->status}'.";

                return;
            }

            if ($assignedLicense->renewal_status === 'expired') {
                $error = "Cannot assign seats for '{$assignedLicense->name}' because the license has expired.";

                return;
            }

            $activeCount = SoftwareLicenseAssignment::where('software_license_id', $assignedLicense->id)
                ->whereNull('revoked_at')
                ->count();

            if ($activeCount >= $assignedLicense->total_seats) {
                $error = "All {$assignedLicense->total_seats} seats for '{$assignedLicense->name}' are already allocated.";

                return;
            }

            if ($isPerDevice) {
                $device = Device::findOrFail((int) $validated['device_id']);

                if ($device->status === 'retired' || $device->lifecycle_stage === 'retirement') {
                    $error = "Cannot assign device license seat to retired device {$device->asset_tag}.";

                    return;
                }

                $alreadyAssigned = SoftwareLicenseAssignment::where('software_license_id', $assignedLicense->id)
                    ->where('device_id', $device->id)
                    ->whereNull('revoked_at')
                    ->exists();

                if ($alreadyAssigned) {
                    $error = "{$device->asset_tag} already holds an active seat for '{$assignedLicense->name}'.";

                    return;
                }

                $assignment = SoftwareLicenseAssignment::create([
                    'software_license_id' => $assignedLicense->id,
                    'employee_id' => ! empty($validated['employee_id']) ? (int) $validated['employee_id'] : null,
                    'device_id' => $device->id,
                    'assigned_at' => now(),
                    'assigned_by_user_id' => auth()->id(),
                    'notes' => $validated['notes'] ?? null,
                ]);

                return;
            }

            $employee = Employee::findOrFail((int) $validated['employee_id']);

            if ($employee->offboarded_at !== null || $employee->is_anonymized) {
                $error = "Cannot assign software seat to offboarded or anonymized employee {$employee->name}.";

                return;
            }

            $alreadyAssigned = SoftwareLicenseAssignment::where('software_license_id', $assignedLicense->id)
                ->where('employee_id', $employee->id)
                ->whereNull('revoked_at')
                ->exists();

            if ($alreadyAssigned) {
                $error = "{$employee->name} already holds an active seat for '{$assignedLicense->name}'.";

                return;
            }

            $assignment = SoftwareLicenseAssignment::create([
                'software_license_id' => $assignedLicense->id,
                'employee_id' => $employee->id,
                'device_id' => ! empty($validated['device_id']) ? (int) $validated['device_id'] : null,
                'assigned_at' => now(),
                'assigned_by_user_id' => auth()->id(),
                'notes' => $validated['notes'] ?? null,
            ]);
        });

        if ($error !== null || ! $assignment || ! $assignedLicense || (! $employee && ! $device)) {
            return back()->with('error', $error ?? 'Unable to assign license seat.');
        }

        $targetLabel = $device?->asset_tag ?? $employee?->name ?? 'assignee';

        AuditLogService::record(
            category: 'license',
            action: 'license.seat_assigned',
            summary: "Assigned '{$assignedLicense->name}' seat to {$targetLabel}",
            subject: $assignedLicense,
            subjectLabel: $assignedLicense->name,
            metadata: [
                'assignment_id' => $assignment->id,
                'allocation_model' => $assignedLicense->allocation_model ?: 'per_user',
                'employee_id' => $employee?->id,
                'employee_name' => $employee?->name,
                'device_id' => $device?->id,
                'asset_tag' => $device?->asset_tag,
            ],
            request: $request,
        );

        return back()->with('success', "Assigned '{$assignedLicense->name}' seat to {$targetLabel}.");
    }

    public function revokeSeat(Request $request, int $id): RedirectResponse
    {
        $initial = SoftwareLicenseAssignment::with('license')->findOrFail($id);
        Gate::authorize('revokeSeat', $initial->license);

        $error = null;
        $assignment = null;

        DB::transaction(function () use ($id, &$error, &$assignment): void {
            $assignment = SoftwareLicenseAssignment::with(['license', 'employee'])
                ->whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($assignment->revoked_at !== null) {
                $error = 'This license seat has already been revoked.';

                return;
            }

            $assignment->update(['revoked_at' => now()]);
        });

        if ($error !== null || ! $assignment) {
            return back()->with('error', $error ?? 'Unable to revoke license seat.');
        }

        $empName = $assignment->employee?->name ?? 'employee';
        $licName = $assignment->license?->name ?? 'license';

        AuditLogService::record(
            category: 'license',
            action: 'license.seat_revoked',
            summary: "Revoked '{$licName}' seat from {$empName}",
            subject: $assignment->license,
            subjectLabel: $licName,
            metadata: [
                'assignment_id' => $assignment->id,
                'employee_id' => $assignment->employee_id,
                'employee_name' => $empName,
            ],
            request: $request,
        );

        return back()->with('success', "Revoked '{$licName}' seat from {$empName}.");
    }

    public function exportPdf(Request $request)
    {
        Gate::authorize('exportPdf', SoftwareLicense::class);

        $licenses = SoftwareLicense::withCount('activeAssignments')
            ->orderBy('name')
            ->get();

        $activeLicenses = $licenses->where('status', 'active');

        $pdf = Pdf::loadView('reports.software_licenses', [
            'licenses' => $licenses,
            'generated_at' => now()->format('F j, Y, g:i A'),
            'total_licenses' => $licenses->count(),
            'active_licenses' => $activeLicenses->count(),
            'total_seats' => (int) $activeLicenses->sum('total_seats'),
            'assigned_seats' => (int) $activeLicenses->sum('active_assignments_count'),
            'annual_spend' => (float) $activeLicenses->sum(fn (SoftwareLicense $l) => $l->annualized_cost),
        ])->setPaper('a4', 'landscape');

        return $pdf->download('itfleet-software-licenses-'.date('Ymd-His').'.pdf');
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        Gate::authorize('exportCsv', SoftwareLicense::class);

        $licenses = SoftwareLicense::withCount('activeAssignments')->orderBy('name')->get();
        $filename = 'itfleet-software-licenses-'.date('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($licenses) {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, [
                'name',
                'vendor',
                'category',
                'license_type',
                'billing_cycle',
                'total_seats',
                'assigned_seats',
                'available_seats',
                'cost_per_seat',
                'annualized_cost',
                'renewal_date',
                'renewal_status',
                'status',
            ]);

            foreach ($licenses as $license) {
                $assigned = (int) $license->active_assignments_count;
                $available = max(0, $license->total_seats - $assigned);

                fputcsv($handle, [
                    $this->sanitizeCsvCell($license->name),
                    $this->sanitizeCsvCell($license->vendor),
                    $this->sanitizeCsvCell($license->category),
                    $this->sanitizeCsvCell($license->license_type),
                    $this->sanitizeCsvCell($license->billing_cycle),
                    $license->total_seats,
                    $assigned,
                    $available,
                    $license->cost_per_seat,
                    $license->annualized_cost,
                    $license->renewal_date ? $license->renewal_date->toDateString() : '',
                    $this->sanitizeCsvCell($license->renewal_status),
                    $this->sanitizeCsvCell($license->status),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateLicensePayload(Request $request): array
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'vendor' => ['required', 'string', 'max:120'],
            'license_key' => ['nullable', 'string', 'max:255'],
            'category' => ['required', Rule::in(SoftwareLicense::CATEGORIES)],
            'license_type' => ['required', Rule::in(SoftwareLicense::LICENSE_TYPES)],
            'allocation_model' => ['nullable', Rule::in(SoftwareLicense::ALLOCATION_MODELS)],
            'billing_cycle' => ['required', Rule::in(SoftwareLicense::BILLING_CYCLES)],
            'total_seats' => ['required', 'integer', 'min:1', 'max:100000'],
            'cost_per_seat' => ['required', 'numeric', 'min:0'],
            'purchase_date' => ['nullable', 'date'],
            'renewal_date' => ['nullable', 'date'],
            'status' => ['required', Rule::in(SoftwareLicense::STATUSES)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $validated['allocation_model'] = $validated['allocation_model'] ?? 'per_user';

        return $validated;
    }

    private function sanitizeCsvCell(?string $value): string
    {
        $text = (string) ($value ?? '');
        if ($text !== '' && preg_match('/^[=+\-@\t\r]/', $text)) {
            return "'".$text;
        }

        return $text;
    }
}
