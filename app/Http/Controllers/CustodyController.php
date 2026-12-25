<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Services\AuditLogService;
use App\Services\MatchingService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;

class CustodyController extends Controller
{
    public const DEFAULT_ACCESSORIES = [
        'Power Adapter / Charger',
        'USB-C / Thunderbolt Dock',
        'Carrying Sleeve / Bag',
        'Wireless Mouse & Keyboard',
        'HDMI / DisplayPort Cable',
        'Privacy Screen Filter',
    ];

    public function index(Request $request): Response
    {
        $activeQuery = Assignment::query()
            ->with([
                'device:id,asset_tag,brand,model,device_type,serial_number,condition,status,location,image_url',
                'employee:id,name,department,role_profile_id',
                'employee.roleProfile:id,name',
                'checkedOutBy:id,name',
            ])
            ->whereNull('unassigned_at');

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $activeQuery->where(function ($q) use ($search): void {
                $q->whereHas('device', function ($dq) use ($search): void {
                    $dq->where('asset_tag', 'like', "%{$search}%")
                        ->orWhere('brand', 'like', "%{$search}%")
                        ->orWhere('model', 'like', "%{$search}%")
                        ->orWhere('serial_number', 'like', "%{$search}%");
                })->orWhereHas('employee', function ($eq) use ($search): void {
                    $eq->where('name', 'like', "%{$search}%")
                        ->orWhere('department', 'like', "%{$search}%");
                });
            });
        }

        $filter = (string) $request->input('filter', 'all');
        if ($filter === 'loaners') {
            $activeQuery->whereNotNull('expected_return_at');
        } elseif ($filter === 'overdue') {
            $activeQuery->whereNotNull('expected_return_at')
                ->whereDate('expected_return_at', '<', now()->toDateString());
        }

        if ($request->filled('device_type')) {
            $deviceType = (string) $request->input('device_type');
            $activeQuery->whereHas('device', fn ($q) => $q->where('device_type', $deviceType));
        }

        $activeAssignments = $activeQuery
            ->orderByRaw('CASE WHEN expected_return_at IS NOT NULL THEN 0 ELSE 1 END')
            ->orderBy('expected_return_at')
            ->orderByDesc('assigned_at')
            ->paginate(15)
            ->withQueryString();

        $recentHistory = Assignment::query()
            ->with([
                'device:id,asset_tag,brand,model,device_type',
                'employee:id,name,department',
                'checkedOutBy:id,name',
                'checkedInBy:id,name',
            ])
            ->whereNotNull('unassigned_at')
            ->orderByDesc('unassigned_at')
            ->limit(15)
            ->get();

        $availableDevices = Device::available()
            ->orderBy('asset_tag')
            ->get(['id', 'asset_tag', 'brand', 'model', 'device_type', 'condition', 'location', 'serial_number']);

        $employees = Employee::query()
            ->with('roleProfile:id,name')
            ->orderBy('name')
            ->get(['id', 'name', 'department', 'role_profile_id']);

        $today = now()->toDateString();
        $stats = [
            'active_deployments' => Assignment::whereNull('unassigned_at')->count(),
            'available_pool' => Device::available()->count(),
            'active_loaners' => Assignment::whereNull('unassigned_at')->whereNotNull('expected_return_at')->count(),
            'overdue_returns' => Assignment::whereNull('unassigned_at')
                ->whereNotNull('expected_return_at')
                ->whereDate('expected_return_at', '<', $today)
                ->count(),
            'checkins_last_30d' => Assignment::whereNotNull('unassigned_at')
                ->where('unassigned_at', '>=', now()->subDays(30))
                ->count(),
        ];

        return Inertia::render('Custody/Index', [
            'active_assignments' => $activeAssignments,
            'recent_history' => $recentHistory,
            'available_devices' => $availableDevices,
            'employees' => $employees,
            'stats' => $stats,
            'accessory_presets' => self::DEFAULT_ACCESSORIES,
            'filters' => [
                'search' => (string) $request->input('search', ''),
                'filter' => $filter,
                'device_type' => (string) $request->input('device_type', ''),
            ],
        ]);
    }

    public function checkout(Request $request, MatchingService $matchingService): RedirectResponse
    {
        $validated = $request->validate([
            'device_id' => ['required', 'integer', 'exists:devices,id'],
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'checkout_condition' => ['required', 'in:excellent,good,fair'],
            'expected_return_at' => ['nullable', 'date', 'after_or_equal:today'],
            'accessories' => ['nullable', 'array'],
            'accessories.*' => ['string', 'max:80'],
            'checkout_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $employee = Employee::with('roleProfile')->findOrFail($validated['employee_id']);

        if ($employee->offboarded_at !== null || $employee->is_anonymized) {
            return redirect()->back()->with('error', "Cannot check out hardware to offboarded or anonymized employee {$employee->name}.");
        }

        $accessories = array_values(array_unique(array_filter($validated['accessories'] ?? [])));
        $device = null;
        $checkoutError = null;

        $assignment = DB::transaction(function () use ($validated, $employee, $matchingService, $accessories, $request, &$device, &$checkoutError): ?Assignment {
            $device = Device::with('stockroom')->whereKey($validated['device_id'])->lockForUpdate()->firstOrFail();

            Gate::authorize('update', $device);

            if ($device->status !== 'available' || $device->activeAssignment()->exists()) {
                $checkoutError = "Device {$device->asset_tag} is not available for check-out.";

                return null;
            }

            if (in_array($device->condition, ['needs_repair', 'retired'], true)) {
                $checkoutError = "Device {$device->asset_tag} cannot be checked out while in {$device->condition} condition.";

                return null;
            }

            if ($device->stockroomTransfers()->where('status', 'in_transit')->exists()) {
                $checkoutError = "Device {$device->asset_tag} cannot be checked out while a stockroom transfer is in transit.";

                return null;
            }

            $matchScore = null;
            if ($device->isComputeDevice() && $employee->roleProfile) {
                $matchScore = round($matchingService->scoreDeviceAgainstRequirements($device, [
                    'cpu_tier' => $employee->roleProfile->min_cpu_tier,
                    'ram_gb' => $employee->roleProfile->min_ram_gb,
                    'storage_gb' => $employee->roleProfile->min_storage_gb,
                    'gpu_tier' => $employee->roleProfile->min_gpu_tier,
                ])['score'], 4);
            }

            $fromStage = $device->lifecycle_stage;

            $device->update([
                'status' => 'assigned',
                'lifecycle_stage' => 'deployment',
                'condition' => $validated['checkout_condition'],
            ]);

            $assignment = Assignment::create([
                'device_id' => $device->id,
                'employee_id' => $employee->id,
                'assigned_at' => now(),
                'expected_return_at' => $validated['expected_return_at'] ?? null,
                'match_score' => $matchScore,
                'assignment_source' => 'manual',
                'checked_out_by_user_id' => $request->user()?->id,
                'checkout_condition' => $validated['checkout_condition'],
                'accessories' => ! empty($accessories) ? $accessories : null,
                'checkout_notes' => $validated['checkout_notes'] ?? null,
            ]);

            $noteParts = ["Checked out to {$employee->name} ({$employee->department}) in {$validated['checkout_condition']} condition."];
            if (! empty($validated['expected_return_at'])) {
                $noteParts[] = "Expected return: {$validated['expected_return_at']}.";
            }
            if (! empty($accessories)) {
                $noteParts[] = 'Accessories: '.implode(', ', $accessories).'.';
            }
            if (! empty($validated['checkout_notes'])) {
                $noteParts[] = $validated['checkout_notes'];
            }

            LifecycleEvent::create([
                'device_id' => $device->id,
                'from_stage' => $fromStage,
                'to_stage' => 'deployment',
                'changed_by_user_id' => $request->user()?->id,
                'notes' => implode(' ', $noteParts),
                'created_at' => now(),
            ]);

            return $assignment;
        });

        if ($checkoutError !== null || ! $assignment || ! $device) {
            return redirect()->back()->with('error', $checkoutError ?? 'Unable to check out device.');
        }

        AuditLogService::record(
            category: 'custody',
            action: 'custody.checked_out',
            summary: "Checked out {$device->asset_tag} ({$device->brand} {$device->model}) to {$employee->name}",
            subject: $device,
            subjectLabel: "{$device->asset_tag} ({$device->brand} {$device->model})",
            metadata: [
                'assignment_id' => $assignment->id,
                'employee_id' => $employee->id,
                'employee_name' => $employee->name,
                'checkout_condition' => $validated['checkout_condition'],
                'expected_return_at' => $validated['expected_return_at'] ?? null,
                'accessories' => $accessories,
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "{$device->asset_tag} checked out to {$employee->name}.");
    }

    public function checkin(Request $request, Assignment $assignment): RedirectResponse
    {
        if ($assignment->unassigned_at !== null) {
            return redirect()->back()->with('error', 'This assignment has already been checked in.');
        }

        $validated = $request->validate([
            'checkin_condition' => ['required', 'in:excellent,good,fair,needs_repair'],
            'return_destination' => ['required', 'in:available,in_repair,retired'],
            'checkin_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $device = null;
        $employee = null;
        $checkinError = null;

        DB::transaction(function () use ($assignment, $validated, $request, &$device, &$employee, &$checkinError): void {
            $lockedAssignment = Assignment::whereKey($assignment->id)->lockForUpdate()->firstOrFail();

            if ($lockedAssignment->unassigned_at !== null) {
                $checkinError = 'This assignment has already been checked in.';

                return;
            }

            $device = Device::with('stockroom')->whereKey($lockedAssignment->device_id)->lockForUpdate()->first();
            $employee = Employee::find($lockedAssignment->employee_id);

            if (! $device) {
                $checkinError = 'Associated hardware asset was not found.';

                return;
            }

            Gate::authorize('update', $device);

            $fromStage = $device->lifecycle_stage;

            $lockedAssignment->update([
                'unassigned_at' => now(),
                'checked_in_by_user_id' => $request->user()?->id,
                'checkin_condition' => $validated['checkin_condition'],
                'checkin_notes' => $validated['checkin_notes'] ?? null,
            ]);

            $targetStatus = $validated['return_destination'];
            $targetStage = match ($targetStatus) {
                'in_repair' => 'maintenance',
                'retired' => 'retirement',
                default => 'reclaimed',
            };
            $targetCondition = $targetStatus === 'retired'
                ? 'retired'
                : ($targetStatus === 'in_repair' ? 'needs_repair' : $validated['checkin_condition']);

            $device->update([
                'status' => $targetStatus,
                'lifecycle_stage' => $targetStage,
                'condition' => $targetCondition,
            ]);

            $custodianName = $employee?->name ?? 'previous custodian';
            $notes = "Checked in from {$custodianName}. Inspection: {$validated['checkin_condition']}. Routed to ".str_replace('_', ' ', $targetStatus).'.';
            if (! empty($validated['checkin_notes'])) {
                $notes .= ' '.$validated['checkin_notes'];
            }

            LifecycleEvent::create([
                'device_id' => $device->id,
                'from_stage' => $fromStage,
                'to_stage' => $targetStage,
                'changed_by_user_id' => $request->user()?->id,
                'notes' => $notes,
                'created_at' => now(),
            ]);
        });

        if ($checkinError !== null || ! $device) {
            return redirect()->back()->with('error', $checkinError ?? 'Unable to check in assignment.');
        }

        AuditLogService::record(
            category: 'custody',
            action: 'custody.checked_in',
            summary: "Checked in {$device->asset_tag} from ".($employee?->name ?? 'custodian').' -> '.str_replace('_', ' ', $validated['return_destination']),
            subject: $device,
            subjectLabel: "{$device->asset_tag} ({$device->brand} {$device->model})",
            metadata: [
                'assignment_id' => $assignment->id,
                'employee_name' => $employee?->name,
                'checkin_condition' => $validated['checkin_condition'],
                'return_destination' => $validated['return_destination'],
                'checkin_notes' => $validated['checkin_notes'] ?? null,
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "{$device->asset_tag} checked in and moved to ".str_replace('_', ' ', $validated['return_destination']).'.');
    }

    /**
     * Download a printable PDF Custody & Handover Receipt for a specific assignment.
     */
    public function receiptPdf(Assignment $assignment): HttpResponse
    {
        $assignment->load([
            'device:id,asset_tag,serial_number,barcode,brand,model,device_type,location,condition,status,warranty_expiry',
            'employee:id,name,department,role_profile_id',
            'employee.roleProfile:id,name',
            'checkedOutBy:id,name',
            'checkedInBy:id,name',
        ]);

        $pdf = Pdf::loadView('reports.custody_receipt', [
            'assignment' => $assignment,
            'generatedAt' => now()->format('F j, Y, g:i A'),
        ])->setPaper('a4', 'portrait');

        $tag = preg_replace('/[^A-Za-z0-9\-_]/', '', (string) ($assignment->device?->asset_tag ?? 'asset'));

        return $pdf->download("itfleet-custody-receipt-{$tag}-{$assignment->id}.pdf");
    }
}
