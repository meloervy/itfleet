<?php

namespace App\Http\Controllers;

use App\Enums\DeviceLifecycleStage;
use App\Exceptions\InvalidLifecycleTransitionException;
use App\Http\Requests\StoreDeviceRequest;
use App\Http\Requests\UpdateDeviceRequest;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Models\Stockroom;
use App\Services\Financial\DepreciationService;
use App\Services\GeminiService;
use App\Services\Inventory\DeviceCsvImportService;
use App\Services\Lifecycle\DeviceLifecycleService;
use App\Services\MatchingService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DeviceController extends Controller
{
    public function index(Request $request): Response
    {
        $query = Device::with(['activeAssignment.employee.roleProfile', 'maintenanceLogs']);

        if ($request->filled('search')) {
            $s = $request->input('search');
            $query->where(function ($q) use ($s) {
                $q->where('asset_tag', 'like', "%{$s}%")
                    ->orWhere('serial_number', 'like', "%{$s}%")
                    ->orWhere('brand', 'like', "%{$s}%")
                    ->orWhere('model', 'like', "%{$s}%")
                    ->orWhere('cpu', 'like', "%{$s}%")
                    ->orWhere('location', 'like', "%{$s}%");
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('lifecycle_stage')) {
            $query->where('lifecycle_stage', $request->input('lifecycle_stage'));
        }

        if ($request->filled('device_type')) {
            $query->where('device_type', $request->input('device_type'));
        }

        if ($request->filled('cpu_tier')) {
            $query->where('cpu_tier', $request->input('cpu_tier'));
        }

        if ($request->filled('condition')) {
            $query->where('condition', $request->input('condition'));
        }

        if ($request->filled('warranty')) {
            $warningDays = (int) config('itam.warranty_warning_days', 60);
            $today = now()->toDateString();
            $warningCutoff = now()->addDays($warningDays)->toDateString();

            match ($request->input('warranty')) {
                'expired' => $query->whereNotNull('warranty_expiry')->whereDate('warranty_expiry', '<', $today),
                'expiring_soon' => $query->whereNotNull('warranty_expiry')
                    ->whereDate('warranty_expiry', '>=', $today)
                    ->whereDate('warranty_expiry', '<=', $warningCutoff),
                'active' => $query->whereNotNull('warranty_expiry')->whereDate('warranty_expiry', '>', $warningCutoff),
                'none' => $query->whereNull('warranty_expiry'),
                default => null,
            };
        }

        $allowedSorts = [
            'created_at' => 'created_at',
            'date' => 'created_at',
            'tag' => 'asset_tag',
            'asset_tag' => 'asset_tag',
            'model' => 'model',
            'brand' => 'brand',
            'specs' => 'ram_gb',
            'ram_gb' => 'ram_gb',
            'storage_gb' => 'storage_gb',
            'location' => 'location',
            'lifecycle' => 'lifecycle_stage',
            'lifecycle_stage' => 'lifecycle_stage',
            'status' => 'status',
            'warranty' => 'warranty_expiry',
            'warranty_expiry' => 'warranty_expiry',
            'year_acquired' => 'year_acquired',
            'purchase_date' => 'purchase_date',
        ];

        $sort = $request->input('sort', 'asset_tag');
        $direction = strtolower($request->input('direction', 'asc')) === 'desc' ? 'desc' : 'asc';
        $sortColumn = $allowedSorts[$sort] ?? 'asset_tag';

        $devices = $query->orderBy($sortColumn, $direction)->paginate(15)->withQueryString();

        $rawCounts = Device::query()
            ->selectRaw('device_type, COUNT(*) as total')
            ->groupBy('device_type')
            ->pluck('total', 'device_type');

        $categoryCounts = [
            'all' => (int) $rawCounts->sum(),
            'laptop' => (int) ($rawCounts['laptop'] ?? 0),
            'desktop' => (int) ($rawCounts['desktop'] ?? 0),
            'monitor' => (int) ($rawCounts['monitor'] ?? 0),
            'mobile' => (int) ($rawCounts['mobile'] ?? 0),
            'peripheral' => (int) ($rawCounts['peripheral'] ?? 0),
        ];

        return Inertia::render('Devices/Index', [
            'devices' => $devices,
            'category_counts' => $categoryCounts,
            'filters' => array_merge(
                $request->only(['search', 'status', 'lifecycle_stage', 'device_type', 'cpu_tier', 'condition', 'warranty']),
                ['sort' => $sort, 'direction' => $direction]
            ),
        ]);
    }

    public function create(): Response
    {
        Gate::authorize('create', Device::class);

        return Inertia::render('Devices/Create', [
            'stockrooms' => Stockroom::where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'code', 'location']),
        ]);
    }

    /**
     * Identify hardware specifications using Gemini AI.
     */
    public function identifySpecs(Request $request, GeminiService $geminiService): JsonResponse
    {
        $validated = $request->validate([
            'query' => ['required', 'string', 'min:2', 'max:200'],
        ]);

        $result = $geminiService->identifyDeviceSpecs($validated['query']);

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    public function store(StoreDeviceRequest $request): RedirectResponse
    {
        Gate::authorize('create', Device::class);

        $validated = $request->normalizedPayload();
        $validated['lifecycle_stage'] = $validated['lifecycle_stage'] ?? 'deployment';

        $device = Device::create($validated);

        // Record initial lifecycle event
        LifecycleEvent::create([
            'device_id' => $device->id,
            'from_stage' => 'new',
            'to_stage' => $device->lifecycle_stage,
            'changed_by_user_id' => auth()->id(),
            'notes' => 'Asset registered into ITAM inventory.',
        ]);

        return redirect()->route('devices.index')->with('success', "Device {$validated['asset_tag']} successfully registered.");
    }

    public function show(Request $request, int $id, DepreciationService $depreciationService): Response
    {
        $device = Device::with([
            'stockroom:id,name,code,location',
            'assignments.employee',
            'activeAssignment.employee.activeLicenseAssignments.license',
            'maintenanceLogs',
            'lifecycleEvents.user',
        ])->findOrFail($id);

        $canViewFinancials = $request->user()?->canViewFinancials() ?? false;
        $devicePayload = $device->toArray();
        $assetTco = $canViewFinancials ? $depreciationService->calculateAssetTco($device) : null;

        if (! $canViewFinancials) {
            $devicePayload['purchase_cost'] = null;
            $devicePayload['current_book_value'] = null;
            $devicePayload['depreciation_rate_percent'] = null;
            $devicePayload['salvage_value'] = null;

            if (! empty($devicePayload['maintenance_logs']) && is_array($devicePayload['maintenance_logs'])) {
                $devicePayload['maintenance_logs'] = array_map(
                    function (array $log): array {
                        $log['cost'] = null;

                        return $log;
                    },
                    $devicePayload['maintenance_logs']
                );
            }
        }

        return Inertia::render('Devices/Show', [
            'device' => $devicePayload,
            'asset_tco' => $assetTco,
            'employees' => Employee::select(['id', 'name', 'department'])->orderBy('name')->get(),
            'stockrooms' => Stockroom::where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'code', 'location']),
            'can_view_financials' => $canViewFinancials,
        ]);
    }

    public function update(UpdateDeviceRequest $request, int $id): RedirectResponse
    {
        $device = Device::with('stockroom')->findOrFail($id);
        Gate::authorize('update', $device);

        $validated = $request->normalizedPayload();

        $oldStage = (string) $device->lifecycle_stage;
        $newStage = (string) $validated['lifecycle_stage'];
        $fromEnum = DeviceLifecycleStage::tryFrom($oldStage);
        $toEnum = DeviceLifecycleStage::tryFrom($newStage);

        if ($fromEnum === DeviceLifecycleStage::Retirement && (
            $newStage !== 'retirement'
            || ($validated['status'] ?? $device->status) !== 'retired'
            || ($validated['condition'] ?? $device->condition) !== 'retired'
        )) {
            throw ValidationException::withMessages([
                'lifecycle_stage' => 'Cannot modify lifecycle stage, status, or condition of a retired asset.',
            ]);
        }

        if ($fromEnum && $toEnum && $oldStage !== $newStage && ! $fromEnum->canTransitionTo($toEnum)) {
            throw ValidationException::withMessages([
                'lifecycle_stage' => "Invalid lifecycle transition from '{$oldStage}' to '{$newStage}'.",
            ]);
        }

        $device->update($validated);

        if ($oldStage !== $newStage) {
            LifecycleEvent::create([
                'device_id' => $device->id,
                'from_stage' => $oldStage,
                'to_stage' => $newStage,
                'changed_by_user_id' => auth()->id(),
                'notes' => 'Lifecycle stage updated via asset edit.',
            ]);
        }

        return back()->with('success', "Device {$device->asset_tag} updated successfully.");
    }

    /**
     * Transition asset lifecycle stage with state-machine guard and audit notes.
     */
    public function updateLifecycle(Request $request, int $id, DeviceLifecycleService $lifecycleService): JsonResponse|RedirectResponse
    {
        $device = Device::with('stockroom')->findOrFail($id);
        Gate::authorize('updateLifecycle', $device);

        $validated = $request->validate([
            'to_stage' => ['required', 'in:acquisition,deployment,reclaimed,maintenance,retirement'],
            'notes' => ['nullable', 'string'],
            'sanitization_certificate' => ['nullable', 'string', 'max:255'],
            'loss_incident_id' => ['nullable', 'string', 'max:100'],
            'assigned_to_employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
        ]);

        $toStage = $validated['to_stage'];

        try {
            $updated = $lifecycleService->transition(
                device: $device,
                toStage: DeviceLifecycleStage::from($toStage),
                options: $validated,
                actorUserId: auth()->id(),
                enforceComplianceInvariants: true,
            );
        } catch (InvalidLifecycleTransitionException $e) {
            if ($request->wantsJson()) {
                return response()->json(['message' => $e->getMessage()], 409);
            }

            return back()->withErrors(['to_stage' => $e->getMessage()]);
        }

        if ($request->wantsJson()) {
            return response()->json(['device' => $updated]);
        }

        return back()->with('success', "Asset {$device->asset_tag} transitioned to {$toStage} stage.");
    }

    /**
     * Directly reclaim a device back into the pool and discover recirculation opportunities.
     */
    public function reclaim(Request $request, int $id, MatchingService $matchingService): JsonResponse|RedirectResponse
    {
        $device = Device::with(['stockroom', 'activeAssignment.employee'])->findOrFail($id);
        Gate::authorize('reclaim', $device);

        if ($device->activeAssignment && $device->activeAssignment->employee) {
            $validated = $request->validate([
                'reason' => ['nullable', 'string', 'in:resignation,role_transition,hardware_upgrade,contract_end,other'],
                'condition' => ['nullable', 'string', 'in:excellent,good,fair,needs_repair'],
                'wipe_confirmed' => ['nullable', 'boolean'],
                'notes' => ['nullable', 'string', 'max:1000'],
            ]);

            $result = $matchingService->reclaimDevice($device->activeAssignment->employee->id, [
                'device_id' => $device->id,
                'reason' => $validated['reason'] ?? 'hardware_upgrade',
                'condition' => $validated['condition'] ?? $device->condition,
                'wipe_confirmed' => $validated['wipe_confirmed'] ?? true,
                'notes' => $validated['notes'] ?? 'Direct asset reclamation to stockroom.',
            ], auth()->id());

            if ($request->wantsJson()) {
                return response()->json($result);
            }

            return back()->with('success', $result['message'])->with('reclaimed_details', $result);
        }

        $fromStage = $device->lifecycle_stage;
        $device->update([
            'status' => 'available',
            'lifecycle_stage' => 'reclaimed',
        ]);

        LifecycleEvent::create([
            'device_id' => $device->id,
            'from_stage' => $fromStage,
            'to_stage' => 'reclaimed',
            'changed_by_user_id' => auth()->id(),
            'notes' => 'Asset returned to pool in reclaimed stage.',
        ]);

        $circulation = $matchingService->findRecirculationMatches($device);

        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'message' => "Device {$device->asset_tag} returned to pool in reclaimed stage.",
                'device' => $device->fresh(),
                'circulation_matches' => $circulation,
            ]);
        }

        return back()->with('success', "Device {$device->asset_tag} returned to pool in reclaimed stage.");
    }

    public function retire(Request $request, int $id, DeviceLifecycleService $lifecycleService): RedirectResponse
    {
        $device = Device::with('stockroom')->findOrFail($id);
        Gate::authorize('retire', $device);

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'in:end_of_life,hardware_failure,lost_or_stolen,sold_or_donated,other'],
            'sanitization_certificate' => ['nullable', 'string', 'max:255'],
            'loss_incident_id' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $reasonLabel = match ($validated['reason'] ?? null) {
            'end_of_life' => 'End of Life / Refresh Cycle',
            'hardware_failure' => 'Hardware Failure (Beyond Economical Repair)',
            'lost_or_stolen' => 'Lost / Stolen Write-Off',
            'sold_or_donated' => 'Sold / Donated / E-Waste Recycled',
            'other' => 'Other Decommission',
            default => null,
        };

        $noteParts = array_filter([
            $reasonLabel ? "Reason: {$reasonLabel}." : null,
            ! empty($validated['sanitization_certificate']) ? "Sanitization Cert: {$validated['sanitization_certificate']}." : null,
            ! empty($validated['loss_incident_id']) ? "Incident/Disposal Ref: {$validated['loss_incident_id']}." : null,
            ! empty($validated['notes']) ? trim((string) $validated['notes']) : null,
        ]);

        try {
            $lifecycleService->transition(
                device: $device,
                toStage: DeviceLifecycleStage::Retirement,
                options: [
                    'sanitization_certificate' => $validated['sanitization_certificate'] ?? null,
                    'loss_incident_id' => $validated['loss_incident_id'] ?? null,
                    'notes' => $noteParts !== []
                        ? implode(' ', $noteParts)
                        : 'Asset decommissioned and retired from active fleet.',
                ],
                actorUserId: auth()->id(),
                enforceComplianceInvariants: true,
            );
        } catch (InvalidLifecycleTransitionException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Device {$device->asset_tag} has been retired.");
    }

    /**
     * Permanently delete a device from inventory.
     * Prevents deletion of devices with active assignments or assigned status.
     */
    public function destroy(int $id): RedirectResponse
    {
        $device = Device::with(['stockroom', 'activeAssignment'])->findOrFail($id);
        Gate::authorize('delete', $device);

        if ($device->activeAssignment) {
            return back()->with('error', "Cannot delete device {$device->asset_tag}: it has an active assignment. Unassign the device first.");
        }

        if ($device->status === 'assigned') {
            return back()->with('error', "Cannot delete device {$device->asset_tag}: status is 'assigned'. Return the device first.");
        }

        $assetTag = $device->asset_tag;
        $device->delete();

        return redirect()->route('devices.index')->with('success', "Device {$assetTag} permanently removed from inventory.");
    }

    /**
     * Export complete hardware asset inventory as a compliance PDF report.
     */
    /**
     * Directly assign a hardware asset to an employee.
     */
    public function assign(Request $request, int $id, MatchingService $matchingService): RedirectResponse
    {
        $device = Device::with('stockroom')->findOrFail($id);
        Gate::authorize('update', $device);

        $validated = $request->validate([
            'employee_id' => ['required', 'exists:employees,id'],
        ]);

        if (in_array($device->status, ['retired', 'in_repair'], true)) {
            return back()->with('error', "Cannot assign device {$device->asset_tag}: current status is '{$device->status}'.");
        }

        $employee = Employee::findOrFail((int) $validated['employee_id']);

        try {
            $matchingService->assignDevice($device->id, $employee->id, 'manual_override');
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Asset {$device->asset_tag} assigned to {$employee->name}.");
    }

    /**
     * Unassign a device from its active custodian and return it to stockroom pool.
     */
    public function unassign(int $id, MatchingService $matchingService): RedirectResponse
    {
        $device = Device::with(['stockroom', 'activeAssignment.employee'])->findOrFail($id);
        Gate::authorize('update', $device);

        if (! $device->activeAssignment) {
            return back()->with('error', "Device {$device->asset_tag} is not currently assigned.");
        }

        $employeeName = $device->activeAssignment->employee?->name ?? 'employee';
        $matchingService->unassignDevice($device->activeAssignment->id);

        return back()->with('success', "Device {$device->asset_tag} unassigned from {$employeeName} and returned to stockroom pool.");
    }

    public function exportPdf(Request $request)
    {
        Gate::authorize('exportPdf', Device::class);

        $devices = Device::with('activeAssignment.employee')
            ->orderBy('asset_tag')
            ->get();

        $pdf = Pdf::loadView('reports.devices_inventory', [
            'devices' => $devices,
            'generated_at' => now()->format('F j, Y, g:i A'),
            'total_assets' => $devices->count(),
            'total_value' => $devices->sum(fn ($d) => $d->current_book_value),
        ])->setPaper('a4', 'landscape');

        return $pdf->download('itfleet-itam-inventory-'.date('Ymd-His').'.pdf');
    }

    /**
     * Export complete hardware asset inventory as a CSV file.
     */
    public function exportCsv(Request $request): StreamedResponse
    {
        Gate::authorize('exportCsv', Device::class);

        $devices = Device::with('activeAssignment.employee')
            ->orderBy('asset_tag')
            ->get();

        $filename = 'itfleet-devices-'.date('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($devices) {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, [
                'asset_tag',
                'serial_number',
                'device_type',
                'brand',
                'model',
                'cpu',
                'cpu_tier',
                'ram_gb',
                'storage_type',
                'storage_gb',
                'gpu',
                'gpu_tier',
                'spec_summary',
                'location',
                'status',
                'lifecycle_stage',
                'condition',
                'purchase_cost',
                'current_book_value',
                'purchase_date',
                'vendor',
                'warranty_expiry',
                'warranty_status',
                'assigned_to',
            ]);

            foreach ($devices as $device) {
                $assignedEmployee = $device->activeAssignment?->employee;
                fputcsv($handle, [
                    $this->sanitizeCsvCell($device->asset_tag),
                    $this->sanitizeCsvCell($device->serial_number ?? ''),
                    $this->sanitizeCsvCell($device->device_type),
                    $this->sanitizeCsvCell($device->brand),
                    $this->sanitizeCsvCell($device->model),
                    $this->sanitizeCsvCell($device->cpu ?? ''),
                    $this->sanitizeCsvCell($device->cpu_tier ?? ''),
                    $device->ram_gb ?? '',
                    $this->sanitizeCsvCell($device->storage_type ?? ''),
                    $device->storage_gb ?? '',
                    $this->sanitizeCsvCell($device->gpu ?? ''),
                    $this->sanitizeCsvCell($device->gpu_tier ?? ''),
                    $this->sanitizeCsvCell($device->spec_summary),
                    $this->sanitizeCsvCell($device->location ?? ''),
                    $this->sanitizeCsvCell($device->status),
                    $this->sanitizeCsvCell($device->lifecycle_stage),
                    $this->sanitizeCsvCell($device->condition),
                    $device->purchase_cost ?? '',
                    $device->current_book_value,
                    $device->purchase_date ? $device->purchase_date->toDateString() : '',
                    $this->sanitizeCsvCell($device->vendor ?? ''),
                    $device->warranty_expiry ? $device->warranty_expiry->toDateString() : '',
                    $this->sanitizeCsvCell($device->warranty_status),
                    $this->sanitizeCsvCell($assignedEmployee?->name ?? ''),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Export ERP-ready depreciation journal CSV for all active hardware assets.
     */
    public function exportDepreciationJournal(DepreciationService $depreciationService): StreamedResponse
    {
        Gate::authorize('exportCsv', Device::class);

        $rows = $depreciationService->generateDepreciationJournalRows();
        $filename = 'itfleet-depreciation-journal-'.date('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($rows): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            fputcsv($handle, [
                'Asset Tag',
                'Asset UUID',
                'Brand',
                'Model',
                'Depreciation Method',
                'Useful Life (Years)',
                'Acquisition Cost',
                'Accumulated Depreciation',
                'Net Book Value',
                'Purchase Date',
                'Vendor',
            ]);

            foreach ($rows as $row) {
                fputcsv($handle, [
                    $this->sanitizeCsvCell($row['asset_tag']),
                    $this->sanitizeCsvCell($row['asset_uuid'] ?? ''),
                    $this->sanitizeCsvCell($row['brand']),
                    $this->sanitizeCsvCell($row['model']),
                    $this->sanitizeCsvCell($row['method']),
                    $row['useful_life_years'],
                    $row['acquisition_cost'],
                    $row['accumulated_depreciation'],
                    $row['net_book_value'],
                    $row['purchase_date'],
                    $this->sanitizeCsvCell($row['vendor']),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Dry-run validate a hardware CSV upload without mutating inventory.
     */
    public function importCsvPreview(Request $request, DeviceCsvImportService $importService): JsonResponse
    {
        Gate::authorize('create', Device::class);

        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:5120'],
        ]);

        return response()->json($importService->preview($request->file('file')->getRealPath()));
    }

    /**
     * Import valid hardware rows from a CSV upload into inventory.
     */
    public function importCsv(Request $request, DeviceCsvImportService $importService): JsonResponse|RedirectResponse
    {
        Gate::authorize('create', Device::class);

        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:5120'],
        ]);

        $result = $importService->import($request->file('file')->getRealPath(), auth()->id());

        if ($request->wantsJson()) {
            return response()->json($result);
        }

        $msg = "Hardware CSV import complete: {$result['imported_count']} added, {$result['skipped_count']} skipped.";

        return back()->with($result['imported_count'] > 0 ? 'success' : 'error', $msg);
    }

    /**
     * Neutralize spreadsheet formula prefixes in exported CSV cells.
     */
    private function sanitizeCsvCell(?string $value): string
    {
        $text = (string) ($value ?? '');
        if ($text !== '' && preg_match('/^[=+\-@\t\r]/', $text)) {
            return "'".$text;
        }

        return $text;
    }
}
