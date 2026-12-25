<?php

namespace App\Services\Lifecycle;

use App\Enums\DeviceLifecycleStage;
use App\Exceptions\InvalidLifecycleTransitionException;
use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Services\WebhookDispatcher;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DeviceLifecycleService
{
    /**
     * Atomically transition a device's lifecycle stage under pessimistic row lock.
     *
     * @param  array<string, mixed>  $options
     *
     * @throws InvalidLifecycleTransitionException
     * @throws ValidationException
     */
    public function transition(
        Device $device,
        DeviceLifecycleStage $toStage,
        array $options = [],
        ?int $actorUserId = null,
        bool $enforceComplianceInvariants = true
    ): Device {
        $webhookPayload = null;

        $updatedDevice = DB::transaction(function () use (
            $device,
            $toStage,
            $options,
            $actorUserId,
            $enforceComplianceInvariants,
            &$webhookPayload
        ): Device {
            $lockedDevice = Device::with(['activeAssignment', 'stockroom'])
                ->whereKey($device->id)
                ->lockForUpdate()
                ->firstOrFail();

            $fromStage = (string) $lockedDevice->lifecycle_stage;
            $fromEnum = DeviceLifecycleStage::tryFrom($fromStage);

            if ($fromEnum === DeviceLifecycleStage::Retirement) {
                throw new InvalidLifecycleTransitionException($fromStage, $toStage->value);
            }

            if ($fromEnum && $fromEnum !== $toStage && ! $fromEnum->canTransitionTo($toStage)) {
                throw new InvalidLifecycleTransitionException($fromStage, $toStage->value);
            }

            if ($enforceComplianceInvariants) {
                $this->assertComplianceInvariants($lockedDevice, $toStage, $options);
            }

            $newStatus = $lockedDevice->status;
            if ($toStage === DeviceLifecycleStage::Maintenance) {
                $newStatus = 'in_repair';
            } elseif ($toStage === DeviceLifecycleStage::Retirement) {
                $newStatus = 'retired';
                if ($lockedDevice->activeAssignment) {
                    $lockedDevice->activeAssignment->update(['unassigned_at' => now()]);
                }
            } elseif ($toStage === DeviceLifecycleStage::Reclaimed) {
                $newStatus = 'available';
                if ($lockedDevice->activeAssignment) {
                    $lockedDevice->activeAssignment->update(['unassigned_at' => now()]);
                }
            } elseif ($toStage === DeviceLifecycleStage::Deployment) {
                if (! empty($options['assigned_to_employee_id']) && ! $lockedDevice->activeAssignment) {
                    $employee = Employee::findOrFail((int) $options['assigned_to_employee_id']);

                    if ($employee->offboarded_at !== null || $employee->is_anonymized) {
                        throw ValidationException::withMessages([
                            'assigned_to_employee_id' => "Cannot deploy hardware to offboarded or anonymized employee {$employee->name}.",
                        ]);
                    }

                    if ($lockedDevice->isComputeDevice()) {
                        $prevCompute = Assignment::with('device')
                            ->where('employee_id', $employee->id)
                            ->where('device_id', '!=', $lockedDevice->id)
                            ->whereNull('unassigned_at')
                            ->whereHas('device', fn ($q) => $q->compute())
                            ->get();

                        foreach ($prevCompute as $prevAssignment) {
                            $prevAssignment->update(['unassigned_at' => now()]);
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
                                    'notes' => "Released from {$employee->name} upon deployment of {$lockedDevice->asset_tag}.",
                                ]);
                            }
                        }
                    }

                    Assignment::create([
                        'device_id' => $lockedDevice->id,
                        'employee_id' => $employee->id,
                        'assigned_at' => now(),
                        'assignment_source' => (string) ($options['assignment_source'] ?? 'lifecycle_transition'),
                        'checked_out_by_user_id' => $actorUserId,
                    ]);
                    $newStatus = 'assigned';
                } elseif ($lockedDevice->status === 'in_repair') {
                    $newStatus = $lockedDevice->activeAssignment ? 'assigned' : 'available';
                }
            }

            $updates = [
                'lifecycle_stage' => $toStage->value,
                'status' => $newStatus,
                'condition' => $toStage === DeviceLifecycleStage::Retirement ? 'retired' : $lockedDevice->condition,
            ];

            if (! empty($options['sanitization_certificate'])) {
                $updates['sanitization_certificate'] = trim((string) $options['sanitization_certificate']);
            }
            if (! empty($options['loss_incident_id'])) {
                $updates['loss_incident_id'] = trim((string) $options['loss_incident_id']);
            }
            if (! empty($options['location'])) {
                $updates['location'] = trim((string) $options['location']);
            }
            if (! empty($options['stockroom_id'])) {
                $updates['stockroom_id'] = (int) $options['stockroom_id'];
            }

            $lockedDevice->update($updates);

            LifecycleEvent::create([
                'device_id' => $lockedDevice->id,
                'from_stage' => $fromStage,
                'to_stage' => $toStage->value,
                'changed_by_user_id' => $actorUserId,
                'notes' => (string) ($options['notes'] ?? 'Stage transitioned by IT Staff.'),
            ]);

            $webhookPayload = [
                'device_id' => $lockedDevice->id,
                'asset_tag' => $lockedDevice->asset_tag,
                'asset_uuid' => $lockedDevice->asset_uuid,
                'from_stage' => $fromStage,
                'to_stage' => $toStage->value,
                'status' => $newStatus,
            ];

            return $lockedDevice->fresh(['activeAssignment.employee', 'stockroom']);
        });

        // Dispatch outside DB::transaction so rolled-back transitions never emit webhooks
        // while RefreshDatabase feature tests still observe synchronous dispatch.
        if ($webhookPayload !== null) {
            WebhookDispatcher::dispatch('asset.state_changed', $webhookPayload);
        }

        return $updatedDevice;
    }

    /**
     * Enforce INV-LIFE-01 (retirement evidence) and INV-LIFE-02 (deployment target).
     *
     * @param  array<string, mixed>  $options
     *
     * @throws ValidationException
     */
    private function assertComplianceInvariants(Device $device, DeviceLifecycleStage $toStage, array $options): void
    {
        if ($toStage === DeviceLifecycleStage::Retirement) {
            $cert = trim((string) ($options['sanitization_certificate'] ?? $device->sanitization_certificate ?? ''));
            $lossId = trim((string) ($options['loss_incident_id'] ?? $device->loss_incident_id ?? ''));

            if ($cert === '' && $lossId === '') {
                throw ValidationException::withMessages([
                    'sanitization_certificate' => ['INV-LIFE-01: Transition to retirement requires a sanitization_certificate or loss_incident_id.'],
                ]);
            }
        }

        if ($toStage === DeviceLifecycleStage::Deployment) {
            $employeeId = $options['assigned_to_employee_id'] ?? $device->activeAssignment?->employee_id;
            $location = trim((string) ($options['location'] ?? $device->location ?? ''));
            $stockroomId = $options['stockroom_id'] ?? $device->stockroom_id;

            if (! $employeeId && $location === '' && ! $stockroomId) {
                throw ValidationException::withMessages([
                    'assigned_to_employee_id' => ['INV-LIFE-02: Transition to deployment requires assigned_to_employee_id or a valid location/stockroom_id.'],
                ]);
            }
        }
    }
}
