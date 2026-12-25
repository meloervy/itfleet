<?php

namespace App\Services\Onboarding;

use App\Models\Assignment;
use App\Models\Consumable;
use App\Models\ConsumableTransaction;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Models\OnboardingKit;
use App\Models\SoftwareLicense;
use App\Models\SoftwareLicenseAssignment;
use App\Services\AuditLogService;
use App\Services\MatchingService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class OnboardingKitService
{
    public function __construct(
        private readonly MatchingService $matchingService,
    ) {}

    /**
     * Atomically provision an onboarding kit (compute hardware, accessories, software seats, and consumables).
     *
     * @param  array<string, mixed>  $options
     * @return array{
     *   assigned_devices: list<array<string, mixed>>,
     *   assigned_licenses: list<array<string, mixed>>,
     *   issued_consumables: list<array<string, mixed>>,
     *   skipped_items: list<string>,
     *   message: string
     * }
     */
    public function provisionKit(
        OnboardingKit $kit,
        Employee $employee,
        array $options = [],
        ?int $actorUserId = null
    ): array {
        $result = DB::transaction(function () use ($kit, $employee, $options, $actorUserId): array {
            $lockedEmployee = Employee::with('roleProfile')->whereKey($employee->id)->lockForUpdate()->firstOrFail();

            if ($lockedEmployee->offboarded_at !== null || $lockedEmployee->is_anonymized) {
                throw new InvalidArgumentException("Cannot provision onboarding kit to offboarded or anonymized employee {$lockedEmployee->name}.");
            }

            $now = now();
            $assignedDevices = [];
            $assignedLicenses = [];
            $issuedConsumables = [];
            $skippedItems = [];
            $provisionedComputeDevice = null;

            // 1. Compute Workstation
            if ($kit->include_compute_device) {
                $computeDevice = $this->resolveAndLockComputeDevice($kit, $lockedEmployee, $options);

                if ($computeDevice) {
                    $this->releaseExistingComputeDevices($lockedEmployee, $computeDevice, $actorUserId, $now);

                    $fromStage = $computeDevice->lifecycle_stage;
                    $computeDevice->update([
                        'status' => 'assigned',
                        'lifecycle_stage' => 'deployment',
                    ]);

                    Assignment::create([
                        'device_id' => $computeDevice->id,
                        'employee_id' => $lockedEmployee->id,
                        'assigned_at' => $now,
                        'assignment_source' => 'onboarding_kit',
                        'checked_out_by_user_id' => $actorUserId,
                        'checkout_condition' => $computeDevice->condition === 'needs_repair' ? 'good' : $computeDevice->condition,
                        'checkout_notes' => "Provisioned via onboarding kit: {$kit->name}",
                    ]);

                    LifecycleEvent::create([
                        'device_id' => $computeDevice->id,
                        'from_stage' => $fromStage,
                        'to_stage' => 'deployment',
                        'changed_by_user_id' => $actorUserId,
                        'notes' => "Provisioned to {$lockedEmployee->name} via onboarding kit '{$kit->name}'.",
                        'created_at' => $now,
                    ]);

                    $provisionedComputeDevice = $computeDevice;
                    $assignedDevices[] = [
                        'id' => $computeDevice->id,
                        'asset_tag' => $computeDevice->asset_tag,
                        'device_type' => $computeDevice->device_type,
                        'label' => "{$computeDevice->brand} {$computeDevice->model}",
                    ];
                } else {
                    $skippedItems[] = 'Compute device: no eligible available unit in stock.';
                }
            }

            // 2. Accessory Hardware
            $accessoryTypes = is_array($kit->accessory_device_types) ? $kit->accessory_device_types : [];
            $usedDeviceIds = $provisionedComputeDevice ? [$provisionedComputeDevice->id] : [];

            foreach ($accessoryTypes as $deviceType) {
                $type = strtolower(trim((string) $deviceType));
                if (! in_array($type, ['monitor', 'mobile', 'peripheral'], true)) {
                    continue;
                }

                $accessory = Device::query()
                    ->where('device_type', $type)
                    ->where('status', 'available')
                    ->whereNotIn('condition', ['needs_repair', 'retired'])
                    ->whereNotIn('id', $usedDeviceIds)
                    ->whereDoesntHave('stockroomTransfers', fn ($q) => $q->where('status', 'in_transit'))
                    ->whereDoesntHave('activeAssignment')
                    ->orderBy('asset_tag')
                    ->lockForUpdate()
                    ->first();

                if (! $accessory) {
                    $skippedItems[] = ucfirst($type).': no available unit in stock.';

                    continue;
                }

                $usedDeviceIds[] = $accessory->id;
                $fromStage = $accessory->lifecycle_stage;

                $accessory->update([
                    'status' => 'assigned',
                    'lifecycle_stage' => 'deployment',
                ]);

                Assignment::create([
                    'device_id' => $accessory->id,
                    'employee_id' => $lockedEmployee->id,
                    'assigned_at' => $now,
                    'assignment_source' => 'onboarding_kit',
                    'checked_out_by_user_id' => $actorUserId,
                    'checkout_condition' => $accessory->condition === 'needs_repair' ? 'good' : $accessory->condition,
                    'checkout_notes' => "Provisioned via onboarding kit: {$kit->name}",
                ]);

                LifecycleEvent::create([
                    'device_id' => $accessory->id,
                    'from_stage' => $fromStage,
                    'to_stage' => 'deployment',
                    'changed_by_user_id' => $actorUserId,
                    'notes' => "Accessory provisioned to {$lockedEmployee->name} via onboarding kit '{$kit->name}'.",
                    'created_at' => $now,
                ]);

                $assignedDevices[] = [
                    'id' => $accessory->id,
                    'asset_tag' => $accessory->asset_tag,
                    'device_type' => $accessory->device_type,
                    'label' => "{$accessory->brand} {$accessory->model}",
                ];
            }

            // 3. Software Licenses (per_user / concurrent -> employee; per_device -> compute device)
            $licenseIds = is_array($kit->software_license_ids) ? $kit->software_license_ids : [];
            foreach (array_unique(array_map('intval', $licenseIds)) as $licenseId) {
                $license = SoftwareLicense::whereKey($licenseId)->lockForUpdate()->first();
                if (! $license) {
                    $skippedItems[] = "License #{$licenseId}: record not found.";

                    continue;
                }

                if ($license->status !== 'active' || $license->renewal_status === 'expired') {
                    $skippedItems[] = "License '{$license->name}': not active or expired.";

                    continue;
                }

                $activeSeats = SoftwareLicenseAssignment::where('software_license_id', $license->id)
                    ->whereNull('revoked_at')
                    ->count();

                if ($activeSeats >= $license->total_seats) {
                    $skippedItems[] = "License '{$license->name}': no available seats.";

                    continue;
                }

                $allocationModel = $license->allocation_model ?: 'per_user';
                if ($allocationModel === 'per_device') {
                    if (! $provisionedComputeDevice) {
                        $skippedItems[] = "License '{$license->name}' (per-device): no compute device assigned in kit.";

                        continue;
                    }

                    $dupDeviceSeat = SoftwareLicenseAssignment::where('software_license_id', $license->id)
                        ->where('device_id', $provisionedComputeDevice->id)
                        ->whereNull('revoked_at')
                        ->exists();

                    if ($dupDeviceSeat) {
                        $skippedItems[] = "License '{$license->name}': already assigned to {$provisionedComputeDevice->asset_tag}.";

                        continue;
                    }

                    SoftwareLicenseAssignment::create([
                        'software_license_id' => $license->id,
                        'employee_id' => null,
                        'device_id' => $provisionedComputeDevice->id,
                        'assigned_at' => $now,
                        'assigned_by_user_id' => $actorUserId,
                        'notes' => "Provisioned via onboarding kit: {$kit->name}",
                    ]);

                    $assignedLicenses[] = [
                        'id' => $license->id,
                        'name' => $license->name,
                        'allocation_model' => $allocationModel,
                        'target' => $provisionedComputeDevice->asset_tag,
                    ];
                } else {
                    $dupUserSeat = SoftwareLicenseAssignment::where('software_license_id', $license->id)
                        ->where('employee_id', $lockedEmployee->id)
                        ->whereNull('revoked_at')
                        ->exists();

                    if ($dupUserSeat) {
                        $skippedItems[] = "License '{$license->name}': employee already holds an active seat.";

                        continue;
                    }

                    SoftwareLicenseAssignment::create([
                        'software_license_id' => $license->id,
                        'employee_id' => $lockedEmployee->id,
                        'device_id' => null,
                        'assigned_at' => $now,
                        'assigned_by_user_id' => $actorUserId,
                        'notes' => "Provisioned via onboarding kit: {$kit->name}",
                    ]);

                    $assignedLicenses[] = [
                        'id' => $license->id,
                        'name' => $license->name,
                        'allocation_model' => $allocationModel,
                        'target' => $lockedEmployee->name,
                    ];
                }
            }

            // 4. Consumables
            $consumableItems = is_array($kit->consumable_items) ? $kit->consumable_items : [];
            foreach ($consumableItems as $item) {
                $consumableId = (int) ($item['consumable_id'] ?? 0);
                $qty = max(1, (int) ($item['quantity'] ?? 1));
                if ($consumableId <= 0) {
                    continue;
                }

                $consumable = Consumable::whereKey($consumableId)->lockForUpdate()->first();
                if (! $consumable) {
                    $skippedItems[] = "Consumable #{$consumableId}: record not found.";

                    continue;
                }

                if ($consumable->qty_on_hand < $qty) {
                    $skippedItems[] = "Consumable '{$consumable->name}': insufficient stock ({$consumable->qty_on_hand}/{$qty}).";

                    continue;
                }

                $newQty = $consumable->qty_on_hand - $qty;
                $consumable->update(['qty_on_hand' => $newQty]);

                ConsumableTransaction::create([
                    'consumable_id' => $consumable->id,
                    'employee_id' => $lockedEmployee->id,
                    'performed_by_user_id' => $actorUserId,
                    'type' => 'issue',
                    'quantity_delta' => -$qty,
                    'qty_after' => $newQty,
                    'notes' => "Onboarding kit: {$kit->name}",
                ]);

                $issuedConsumables[] = [
                    'id' => $consumable->id,
                    'sku' => $consumable->sku,
                    'name' => $consumable->name,
                    'quantity' => $qty,
                ];
            }

            $message = sprintf(
                "Provisioned kit '%s' to %s: %d device(s), %d license seat(s), %d consumable item(s)%s.",
                $kit->name,
                $lockedEmployee->name,
                count($assignedDevices),
                count($assignedLicenses),
                count($issuedConsumables),
                $skippedItems !== [] ? ' ('.count($skippedItems).' skipped)' : ''
            );

            return [
                'assigned_devices' => $assignedDevices,
                'assigned_licenses' => $assignedLicenses,
                'issued_consumables' => $issuedConsumables,
                'skipped_items' => $skippedItems,
                'message' => $message,
            ];
        });

        Cache::forget('itfleet:nav_counts');

        AuditLogService::record(
            category: 'custody',
            action: 'custody.onboarding_kit_provisioned',
            summary: $result['message'],
            subject: $employee,
            subjectLabel: $employee->name,
            metadata: [
                'kit_id' => $kit->id,
                'kit_name' => $kit->name,
                'assigned_devices' => $result['assigned_devices'],
                'assigned_licenses' => $result['assigned_licenses'],
                'issued_consumables' => $result['issued_consumables'],
                'skipped_items' => $result['skipped_items'],
            ],
        );

        return $result;
    }

    /**
     * @param  array<string, mixed>  $options
     */
    private function resolveAndLockComputeDevice(OnboardingKit $kit, Employee $employee, array $options): ?Device
    {
        if (! empty($options['compute_device_id'])) {
            $selected = Device::whereKey((int) $options['compute_device_id'])
                ->lockForUpdate()
                ->first();

            if (! $selected
                || ! $selected->isComputeDevice()
                || $selected->status !== 'available'
                || in_array($selected->condition, ['needs_repair', 'retired'], true)
                || $selected->activeAssignment()->exists()
                || $selected->stockroomTransfers()->where('status', 'in_transit')->exists()
            ) {
                throw new InvalidArgumentException('Selected compute device is not available for onboarding kit provisioning.');
            }

            return $selected;
        }

        $profile = $kit->roleProfile ?? $employee->roleProfile;

        if ($profile) {
            $ranked = $this->matchingService->rankDevices([
                'min_cpu_tier' => $profile->min_cpu_tier,
                'min_ram_gb' => $profile->min_ram_gb,
                'min_storage_gb' => $profile->min_storage_gb,
                'requires_gpu' => (bool) $profile->requires_gpu,
                'min_gpu_tier' => $profile->min_gpu_tier ?? 'none',
                'portability_required' => (bool) $profile->portability_required,
            ], null, true);

            $candidateIds = array_column($ranked['matches'] ?? [], 'device_id');
            foreach ($candidateIds as $candidateId) {
                $candidate = Device::whereKey((int) $candidateId)
                    ->where('status', 'available')
                    ->whereNotIn('condition', ['needs_repair', 'retired'])
                    ->whereDoesntHave('stockroomTransfers', fn ($q) => $q->where('status', 'in_transit'))
                    ->whereDoesntHave('activeAssignment')
                    ->lockForUpdate()
                    ->first();

                if ($candidate) {
                    return $candidate;
                }
            }
        }

        return Device::query()
            ->compute()
            ->where('status', 'available')
            ->whereNotIn('condition', ['needs_repair', 'retired'])
            ->whereDoesntHave('stockroomTransfers', fn ($q) => $q->where('status', 'in_transit'))
            ->whereDoesntHave('activeAssignment')
            ->orderByRaw("CASE WHEN device_type = 'laptop' THEN 0 ELSE 1 END ASC")
            ->orderBy('asset_tag')
            ->lockForUpdate()
            ->first();
    }

    private function releaseExistingComputeDevices(Employee $employee, Device $newDevice, ?int $actorUserId, $now): void
    {
        $prevCompute = Assignment::with('device')
            ->where('employee_id', $employee->id)
            ->where('device_id', '!=', $newDevice->id)
            ->whereNull('unassigned_at')
            ->whereHas('device', fn ($q) => $q->compute())
            ->get();

        foreach ($prevCompute as $prevAssignment) {
            $prevAssignment->update(['unassigned_at' => $now]);

            if ($prevAssignment->device && $prevAssignment->device->status === 'assigned') {
                $prevStage = $prevAssignment->device->lifecycle_stage;
                $prevAssignment->device->update([
                    'status' => 'available',
                    'lifecycle_stage' => 'reclaimed',
                ]);

                LifecycleEvent::create([
                    'device_id' => $prevAssignment->device->id,
                    'from_stage' => $prevStage,
                    'to_stage' => 'reclaimed',
                    'changed_by_user_id' => $actorUserId,
                    'notes' => "Released from {$employee->name} during onboarding kit provisioning of {$newDevice->asset_tag}.",
                    'created_at' => $now,
                ]);
            }
        }
    }
}
