<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\DeviceLifecycleStage;
use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Models\Stockroom;
use App\Services\AuditLogService;
use App\Services\WebhookDispatcher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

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

        return response()->json(
            $query->orderBy('asset_tag')->paginate((int) min(100, max(1, (int) $request->input('per_page', 25))))
        );
    }

    public function show(Device $device): JsonResponse
    {
        $device->load(['stockroom:id,name,code,location', 'activeAssignment.employee:id,name,department', 'lifecycleEvents']);

        return response()->json(['data' => $device]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'asset_tag' => ['required', 'string', 'max:50', 'unique:devices,asset_tag'],
            'serial_number' => ['nullable', 'string', 'max:100', 'unique:devices,serial_number'],
            'barcode' => ['nullable', 'string', 'max:100'],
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
        $validated = $request->validate([
            'serial_number' => ['nullable', 'string', 'max:100', 'unique:devices,serial_number,'.$device->id],
            'barcode' => ['nullable', 'string', 'max:100'],
            'brand' => ['sometimes', 'required', 'string', 'max:100'],
            'model' => ['sometimes', 'required', 'string', 'max:100'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'condition' => ['sometimes', 'required', 'in:excellent,good,fair,needs_repair,retired'],
            'eol_date' => ['nullable', 'date'],
            'eos_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        $device->update($validated);

        return response()->json(['data' => $device->fresh()]);
    }

    /**
     * Transition asset lifecycle stage with strict Section 2.2 invariants (INV-LIFE-01, INV-LIFE-02).
     */
    public function transitionLifecycle(Request $request, Device $device): JsonResponse
    {
        $validated = $request->validate([
            'to_stage' => ['required', 'in:acquisition,deployment,reclaimed,maintenance,retirement'],
            'sanitization_certificate' => ['nullable', 'string', 'max:255'],
            'loss_incident_id' => ['nullable', 'string', 'max:100'],
            'assigned_to_employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $fromStage = (string) $device->lifecycle_stage;
        $fromEnum = DeviceLifecycleStage::tryFrom($fromStage);
        $toEnum = DeviceLifecycleStage::from($validated['to_stage']);

        if ($fromEnum && ! $fromEnum->canTransitionTo($toEnum)) {
            return response()->json([
                'message' => "Invalid lifecycle transition from '{$fromStage}' to '{$toEnum->value}'.",
            ], 409);
        }

        // INV-LIFE-01: Transition to retirement requires NIST 800-88 sanitization cert or Loss/Theft Incident ID
        if ($toEnum === DeviceLifecycleStage::Retirement) {
            $cert = trim((string) ($validated['sanitization_certificate'] ?? $device->sanitization_certificate ?? ''));
            $lossId = trim((string) ($validated['loss_incident_id'] ?? $device->loss_incident_id ?? ''));

            if ($cert === '' && $lossId === '') {
                return response()->json([
                    'message' => 'INV-LIFE-01: Transition to retirement requires a sanitization_certificate or loss_incident_id.',
                    'errors' => [
                        'sanitization_certificate' => ['A NIST 800-88 sanitization_certificate or loss_incident_id is required.'],
                    ],
                ], 422);
            }
        }

        // INV-LIFE-02: Transition to deployment requires assigned_to_employee_id or assigned location/stockroom
        if ($toEnum === DeviceLifecycleStage::Deployment) {
            $employeeId = $validated['assigned_to_employee_id'] ?? $device->activeAssignment?->employee_id;
            $location = trim((string) ($validated['location'] ?? $device->location ?? ''));
            $stockroomId = $validated['stockroom_id'] ?? $device->stockroom_id;

            if (! $employeeId && $location === '' && ! $stockroomId) {
                return response()->json([
                    'message' => 'INV-LIFE-02: Transition to deployment requires assigned_to_employee_id or a valid location/stockroom_id.',
                    'errors' => [
                        'assigned_to_employee_id' => ['Provide assigned_to_employee_id, location, or stockroom_id to deploy an asset.'],
                    ],
                ], 422);
            }
        }

        DB::transaction(function () use ($request, $device, $validated, $fromStage, $toEnum): void {
            $newStatus = $device->status;
            if ($toEnum === DeviceLifecycleStage::Maintenance) {
                $newStatus = 'in_repair';
            } elseif ($toEnum === DeviceLifecycleStage::Retirement) {
                $newStatus = 'retired';
                if ($device->activeAssignment) {
                    $device->activeAssignment->update(['unassigned_at' => now()]);
                }
            } elseif ($toEnum === DeviceLifecycleStage::Reclaimed) {
                $newStatus = 'available';
                if ($device->activeAssignment) {
                    $device->activeAssignment->update(['unassigned_at' => now()]);
                }
            } elseif ($toEnum === DeviceLifecycleStage::Deployment) {
                if (! empty($validated['assigned_to_employee_id']) && ! $device->activeAssignment) {
                    $employee = Employee::findOrFail((int) $validated['assigned_to_employee_id']);
                    Assignment::create([
                        'device_id' => $device->id,
                        'employee_id' => $employee->id,
                        'assigned_at' => now(),
                        'assignment_source' => 'api_v1',
                        'checked_out_by_user_id' => $request->user()?->id,
                    ]);
                    $newStatus = 'assigned';
                } elseif ($device->status === 'in_repair') {
                    $newStatus = $device->activeAssignment ? 'assigned' : 'available';
                }
            }

            $updates = [
                'lifecycle_stage' => $toEnum->value,
                'status' => $newStatus,
                'condition' => $toEnum === DeviceLifecycleStage::Retirement ? 'retired' : $device->condition,
            ];

            if (! empty($validated['sanitization_certificate'])) {
                $updates['sanitization_certificate'] = $validated['sanitization_certificate'];
            }
            if (! empty($validated['loss_incident_id'])) {
                $updates['loss_incident_id'] = $validated['loss_incident_id'];
            }
            if (! empty($validated['location'])) {
                $updates['location'] = $validated['location'];
            }
            if (! empty($validated['stockroom_id'])) {
                $updates['stockroom_id'] = $validated['stockroom_id'];
            }

            $device->update($updates);

            LifecycleEvent::create([
                'device_id' => $device->id,
                'from_stage' => $fromStage,
                'to_stage' => $toEnum->value,
                'changed_by_user_id' => $request->user()?->id,
                'notes' => $validated['notes'] ?? 'Lifecycle transition via REST API v1.',
            ]);
        });

        WebhookDispatcher::dispatch('asset.state_changed', [
            'device_id' => $device->id,
            'asset_tag' => $device->asset_tag,
            'asset_uuid' => $device->asset_uuid,
            'from_stage' => $fromStage,
            'to_stage' => $toEnum->value,
            'status' => $device->fresh()->status,
        ]);

        return response()->json(['data' => $device->fresh(['activeAssignment.employee', 'stockroom'])]);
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
        $locationMismatch = $expectedStockroomId !== null && (int) $expectedStockroomId !== (int) $stockroom->id;

        $updates = ['last_audited_at' => now()];
        if ($reconcile) {
            $updates['stockroom_id'] = $stockroom->id;
            $updates['location'] = $stockroom->location;
        }

        $device->update($updates);

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.api_audit_scan',
            summary: "API audit scan of {$device->asset_tag} at {$stockroom->name}",
            subject: $device,
            subjectLabel: $device->asset_tag,
            metadata: [
                'identifier' => $identifier,
                'expected_stockroom_id' => $expectedStockroomId,
                'actual_stockroom_id' => $stockroom->id,
                'location_mismatch' => $locationMismatch,
                'reconciled' => $reconcile,
            ],
            request: $request,
        );

        return response()->json([
            'data' => $device->fresh('stockroom:id,name,code'),
            'location_mismatch' => $locationMismatch,
            'reconciled' => $reconcile,
        ]);
    }
}
