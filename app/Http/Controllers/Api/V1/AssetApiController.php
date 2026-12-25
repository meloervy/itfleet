<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\DeviceLifecycleStage;
use App\Exceptions\InvalidLifecycleTransitionException;
use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\LifecycleEvent;
use App\Models\Stockroom;
use App\Services\AuditLogService;
use App\Services\Lifecycle\DeviceLifecycleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class AssetApiController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Device::query()->with(['stockroom:id,name,code', 'activeAssignment.employee:id,name,department']);

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }
        if ($request->filled('device_type')) {
            $query->where('device_type', (string) $request->input('device_type'));
        }
        if ($request->filled('lifecycle_stage')) {
            $query->where('lifecycle_stage', (string) $request->input('lifecycle_stage'));
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->input('search'));
            $query->where(function ($q) use ($s): void {
                $q->where('asset_tag', 'like', "%{$s}%")
                    ->orWhere('serial_number', 'like', "%{$s}%")
                    ->orWhere('asset_uuid', 'like', "%{$s}%")
                    ->orWhere('brand', 'like', "%{$s}%")
                    ->orWhere('model', 'like', "%{$s}%");
            });
        }

        $canViewFinancials = $request->user()?->canViewFinancials() ?? false;

        $paginator = $query->orderBy('asset_tag')->paginate((int) min(100, max(1, (int) $request->input('per_page', 25))));

        if (! $canViewFinancials) {
            $paginator->getCollection()->transform(fn (Device $device): Device => $this->redactDeviceFinancials($device));
        }

        return response()->json($paginator);
    }

    public function show(Request $request, Device $device): JsonResponse
    {
        $device->load(['stockroom:id,name,code,location', 'activeAssignment.employee:id,name,department', 'lifecycleEvents']);

        if (! ($request->user()?->canViewFinancials() ?? false)) {
            $this->redactDeviceFinancials($device);
        }

        return response()->json(['data' => $device]);
    }

    private function redactDeviceFinancials(Device $device): Device
    {
        $device->setAttribute('purchase_cost', null);
        $device->setAttribute('depreciation_rate_percent', null);
        $device->setAttribute('salvage_value', null);
        $device->makeHidden(['purchase_cost', 'current_book_value', 'depreciation_rate_percent', 'salvage_value']);

        return $device;
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'asset_tag' => ['required', 'string', 'max:50', 'unique:devices,asset_tag'],
            'serial_number' => ['nullable', 'string', 'max:100', 'unique:devices,serial_number'],
            'barcode' => ['nullable', 'string', 'max:100', 'unique:devices,barcode'],
            'device_type' => ['required', 'in:laptop,desktop,monitor,mobile,peripheral'],
            'brand' => ['required', 'string', 'max:100'],
            'model' => ['required', 'string', 'max:100'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'cpu' => ['nullable', 'string', 'max:150'],
            'cpu_tier' => ['nullable', 'in:entry,mid,high,workstation'],
            'ram_gb' => ['nullable', 'integer', 'min:1'],
            'storage_type' => ['nullable', 'in:HDD,SSD'],
            'storage_gb' => ['nullable', 'integer', 'min:1'],
            'gpu_tier' => ['nullable', 'in:none,integrated,dedicated-entry,dedicated-high'],
            'year_acquired' => ['nullable', 'integer', 'min:2000', 'max:'.(date('Y') + 1)],
            'purchase_cost' => ['nullable', 'numeric', 'min:0'],
            'condition' => ['nullable', 'in:excellent,good,fair,needs_repair,retired'],
            'status' => ['nullable', 'in:available,assigned,in_repair,retired'],
            'lifecycle_stage' => ['nullable', 'in:acquisition,deployment,reclaimed,maintenance,retirement'],
            'eol_date' => ['nullable', 'date'],
            'eos_date' => ['nullable', 'date'],
        ]);

        $device = Device::create([
            ...$validated,
            'year_acquired' => $validated['year_acquired'] ?? (int) now()->year,
            'condition' => $validated['condition'] ?? 'good',
            'status' => $validated['status'] ?? 'available',
            'lifecycle_stage' => $validated['lifecycle_stage'] ?? 'acquisition',
            'gpu_tier' => $validated['gpu_tier'] ?? (in_array($validated['device_type'], Device::COMPUTE_TYPES, true) ? 'integrated' : 'none'),
        ]);

        LifecycleEvent::create([
            'device_id' => $device->id,
            'from_stage' => 'new',
            'to_stage' => $device->lifecycle_stage,
            'changed_by_user_id' => $request->user()?->id,
            'notes' => 'Asset registered via REST API v1.',
        ]);

        return response()->json(['data' => $device->fresh()], 201);
    }

    public function update(Request $request, Device $device): JsonResponse
    {
        $device->loadMissing('stockroom');
        Gate::authorize('update', $device);

        $validated = $request->validate([
            'serial_number' => ['nullable', 'string', 'max:100', 'unique:devices,serial_number,'.$device->id],
            'barcode' => ['nullable', 'string', 'max:100', 'unique:devices,barcode,'.$device->id],
            'brand' => ['sometimes', 'required', 'string', 'max:100'],
            'model' => ['sometimes', 'required', 'string', 'max:100'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'condition' => ['sometimes', 'required', 'in:excellent,good,fair,needs_repair,retired'],
            'eol_date' => ['nullable', 'date'],
            'eos_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        if ($device->lifecycle_stage === 'retirement' && array_key_exists('condition', $validated) && $validated['condition'] !== 'retired') {
            throw ValidationException::withMessages([
                'condition' => 'Cannot change condition of a retired asset.',
            ]);
        }

        $device->update($validated);

        return response()->json(['data' => $device->fresh()]);
    }

    /**
     * Transition asset lifecycle stage with strict Section 2.2 invariants (INV-LIFE-01, INV-LIFE-02).
     */
    public function transitionLifecycle(Request $request, Device $device, DeviceLifecycleService $lifecycleService): JsonResponse
    {
        $device->loadMissing('stockroom');
        Gate::authorize('updateLifecycle', $device);

        $validated = $request->validate([
            'to_stage' => ['required', 'in:acquisition,deployment,reclaimed,maintenance,retirement'],
            'sanitization_certificate' => ['nullable', 'string', 'max:255'],
            'loss_incident_id' => ['nullable', 'string', 'max:100'],
            'assigned_to_employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        try {
            $updated = $lifecycleService->transition(
                device: $device,
                toStage: DeviceLifecycleStage::from($validated['to_stage']),
                options: [
                    ...$validated,
                    'assignment_source' => 'api_v1',
                    'notes' => $validated['notes'] ?? 'Lifecycle transition via REST API v1.',
                ],
                actorUserId: $request->user()?->id,
                enforceComplianceInvariants: true,
            );
        } catch (InvalidLifecycleTransitionException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }

        return response()->json(['data' => $updated]);
    }

    /**
     * Mobile scanner endpoint for barcode/QR physical inventory audit.
     */
    public function auditScan(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'identifier' => ['required', 'string', 'max:120'],
            'stockroom_id' => ['required', 'integer', 'exists:stockrooms,id'],
            'reconcile' => ['nullable', 'boolean'],
        ]);

        $identifier = trim($validated['identifier']);
        $stockroom = Stockroom::findOrFail($validated['stockroom_id']);
        $reconcile = array_key_exists('reconcile', $validated) ? (bool) $validated['reconcile'] : true;

        $device = Device::query()
            ->where('barcode', $identifier)
            ->orWhere('asset_tag', $identifier)
            ->orWhere('serial_number', $identifier)
            ->first();

        if (! $device) {
            return response()->json(['message' => "Asset '{$identifier}' not found."], 404);
        }

        $expectedStockroomId = $device->stockroom_id;
        $custodyMismatch = $device->status === 'assigned';
        $locationMismatch = $expectedStockroomId !== null && (int) $expectedStockroomId !== (int) $stockroom->id;
        $didReconcile = $reconcile && ! $custodyMismatch;

        $updates = ['last_audited_at' => now()];
        if ($didReconcile) {
            $updates['stockroom_id'] = $stockroom->id;
            $updates['location'] = $stockroom->location;
        }

        $device->update($updates);

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.api_audit_scan',
            summary: $custodyMismatch
                ? "API audit scan of assigned asset {$device->asset_tag} at {$stockroom->name} (custody mismatch flagged)"
                : "API audit scan of {$device->asset_tag} at {$stockroom->name}",
            subject: $device,
            subjectLabel: $device->asset_tag,
            metadata: [
                'identifier' => $identifier,
                'expected_stockroom_id' => $expectedStockroomId,
                'actual_stockroom_id' => $stockroom->id,
                'custody_mismatch' => $custodyMismatch,
                'location_mismatch' => $locationMismatch,
                'reconciled' => $didReconcile,
            ],
            request: $request,
        );

        return response()->json([
            'data' => $device->fresh('stockroom:id,name,code'),
            'custody_mismatch' => $custodyMismatch,
            'location_mismatch' => $locationMismatch,
            'reconciled' => $didReconcile,
        ]);
    }
}
