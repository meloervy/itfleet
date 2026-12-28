<?php

namespace App\Services\Matching;

use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Services\AuditLogService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class PeerSwapEngine
{
    public const MIN_UNDERPROVISIONED_GAIN = 0.10;

    public const MIN_NET_SCORE_GAIN = 0.15;

    public const MAX_DONOR_POST_DEFICIT = 0.15;

    public function __construct(private readonly DeviceScoringEngine $scorer) {}

    /**
     * Find direct 2-way peer swap opportunities between active compute custodians.
     *
     * Operates purely on active fleet assignments (works even with zero idle stockroom units).
     *
     * @param  array<string, mixed>|null  $focusRequirements
     * @return array<int, array<string, mixed>>
     */
    public function findPeerSwaps(
        ?int $focusEmployeeId = null,
        ?array $focusRequirements = null,
        bool $disjoint = true
    ): array {
        $activeAssignments = Assignment::with(['device', 'employee.roleProfile'])
            ->whereNull('unassigned_at')
            ->get();

        $participants = [];
        foreach ($activeAssignments as $assignment) {
            $employee = $assignment->employee;
            $device = $assignment->device;

            if (! $employee || ! $device || ! $device->isComputeDevice()) {
                continue;
            }

            if ($employee->offboarded_at !== null || $employee->is_anonymized) {
                continue;
            }

            if (in_array($device->status, ['retired', 'in_repair'], true)) {
                continue;
            }

            if (in_array(strtolower((string) ($device->condition ?? '')), ['poor', 'needs_repair', 'retired', 'degraded'], true)) {
                continue;
            }

            if (isset($participants[$employee->id])) {
                continue;
            }

            $requirements = $this->resolveRequirements($employee, $focusEmployeeId, $focusRequirements);
            if (! $this->scorer->hasRequirements($requirements)) {
                continue;
            }

            $eval = $this->scorer->evaluateDevice($device, $requirements, false);

            $participants[$employee->id] = [
                'assignment' => $assignment,
                'employee' => $employee,
                'device' => $device,
                'requirements' => $requirements,
                'eval' => $eval,
                'value' => $this->scorer->estimateDeviceValuePhp($device),
            ];
        }

        if (count($participants) < 2) {
            return [];
        }

        $participantList = array_values($participants);
        $bestByPair = [];

        foreach ($participantList as $under) {
            $underEmployee = $under['employee'];
            $underDevice = $under['device'];
            $underEval = $under['eval'];

            if ($focusEmployeeId !== null && (int) $underEmployee->id !== $focusEmployeeId) {
                continue;
            }

            $needsUpgrade = $underEval['deficit_score'] > 0.0
                || $underEval['disqualified']
                || $underEval['score'] < DeviceScoringEngine::MATCH_THRESHOLD;

            if (! $needsUpgrade) {
                continue;
            }

            foreach ($participantList as $peer) {
                $peerEmployee = $peer['employee'];
                $peerDevice = $peer['device'];
                $peerEval = $peer['eval'];

                if ($underEmployee->id === $peerEmployee->id || $underDevice->id === $peerDevice->id) {
                    continue;
                }

                $hasSurplus = $peerEval['waste_index'] >= 0.25
                    || $peerEval['mismatch_classification'] === 'over-provisioned'
                    || $peer['value'] > $under['value'];

                if (! $hasSurplus) {
                    continue;
                }

                $underNew = $this->scorer->evaluateDevice($peerDevice, $under['requirements'], false);
                $peerNew = $this->scorer->evaluateDevice($underDevice, $peer['requirements'], false);

                if ($underNew['disqualified'] || $peerNew['disqualified']) {
                    continue;
                }

                if ($underNew['score'] < DeviceScoringEngine::MATCH_THRESHOLD || $peerNew['score'] < DeviceScoringEngine::MATCH_THRESHOLD) {
                    continue;
                }

                $underGain = round($underNew['score'] - $underEval['score'], 3);
                $peerDelta = round($peerNew['score'] - $peerEval['score'], 3);
                $netScoreGain = round($underGain + $peerDelta, 3);
                $deficitReduction = round($underEval['deficit_score'] - $underNew['deficit_score'], 3);

                if ($underGain < self::MIN_UNDERPROVISIONED_GAIN || $deficitReduction <= 0.0) {
                    continue;
                }

                if ($peerNew['deficit_score'] > max(self::MAX_DONOR_POST_DEFICIT, $peerEval['deficit_score'])) {
                    continue;
                }

                if ($netScoreGain < self::MIN_NET_SCORE_GAIN) {
                    continue;
                }

                $locA = trim((string) ($underEmployee->location ?: $underDevice->location ?: ''));
                $locB = trim((string) ($peerEmployee->location ?: $peerDevice->location ?: ''));
                $sameLocation = $locA !== '' && $locB !== '' && strtolower($locA) === strtolower($locB);

                $tradeoffNotes = [];
                $portabilityTradeoff = false;
                if ($underNew['subscores']['portability'] < $underEval['subscores']['portability']) {
                    $portabilityTradeoff = true;
                    $tradeoffNotes[] = "{$underEmployee->name} transitions from {$underDevice->device_type} to {$peerDevice->device_type}.";
                }
                if ($peerNew['subscores']['portability'] < $peerEval['subscores']['portability']) {
                    $portabilityTradeoff = true;
                    $tradeoffNotes[] = "{$peerEmployee->name} transitions from {$peerDevice->device_type} to {$underDevice->device_type}.";
                }
                if (! $sameLocation && $locA !== '' && $locB !== '') {
                    $tradeoffNotes[] = "Cross-location exchange ({$locA} ↔ {$locB}).";
                }

                $wasteReduction = round(
                    max(0.0, ($peerEval['waste_index'] - $peerNew['waste_index']) + ($underEval['waste_index'] - $underNew['waste_index'])),
                    3
                );

                $locationBonus = $sameLocation ? 0.08 : 0.0;
                $tradeoffPenalty = $portabilityTradeoff ? 0.08 : 0.0;

                $feasibilityScore = round(
                    min(
                        0.99,
                        max(
                            0.50,
                            ($underNew['score'] * 0.45)
                            + ($peerNew['score'] * 0.35)
                            + min(0.20, $netScoreGain * 0.35)
                            + $locationBonus
                            - $tradeoffPenalty
                        )
                    ),
                    3
                );

                $capexSavedPhp = $peer['value'];
                $underRoleName = $underEmployee->roleProfile?->name ?? 'Target Role';
                $peerRoleName = $peerEmployee->roleProfile?->name ?? 'Peer Role';

                $rationale = sprintf(
                    'Direct 2-Way Peer Swap: %s (%s) is under-provisioned on %s (%d%% match) while %s (%s) holds surplus hardware %s (%d%% waste). Swapping directly lifts %s to %d%% and keeps %s at %d%% with zero stockroom inventory required (CapEx Avoided: ₱%s).',
                    $underEmployee->name,
                    $underRoleName,
                    $underDevice->asset_tag,
                    (int) round($underEval['score'] * 100),
                    $peerEmployee->name,
                    $peerRoleName,
                    $peerDevice->asset_tag,
                    (int) round($peerEval['waste_index'] * 100),
                    $underEmployee->name,
                    (int) round($underNew['score'] * 100),
                    $peerEmployee->name,
                    (int) round($peerNew['score'] * 100),
                    number_format($capexSavedPhp, 2)
                );

                $candidate = [
                    'employee_a' => $this->formatEmployeeSummary($underEmployee),
                    'device_a' => $this->formatDeviceSummary($underDevice),
                    'employee_b' => $this->formatEmployeeSummary($peerEmployee),
                    'device_b' => $this->formatDeviceSummary($peerDevice),
                    'employee_a_before_score' => round($underEval['score'], 3),
                    'employee_a_after_score' => round($underNew['score'], 3),
                    'employee_a_before_deficit' => round($underEval['deficit_score'], 3),
                    'employee_a_after_deficit' => round($underNew['deficit_score'], 3),
                    'employee_b_before_score' => round($peerEval['score'], 3),
                    'employee_b_after_score' => round($peerNew['score'], 3),
                    'employee_b_before_waste' => round($peerEval['waste_index'], 3),
                    'employee_b_after_waste' => round($peerNew['waste_index'], 3),
                    'net_score_gain' => $netScoreGain,
                    'deficit_reduction' => $deficitReduction,
                    'waste_reduction' => $wasteReduction,
                    'feasibility_score' => $feasibilityScore,
                    'capex_saved_php' => $capexSavedPhp,
                    'same_location' => $sameLocation,
                    'portability_tradeoff' => $portabilityTradeoff,
                    'tradeoff_notes' => $tradeoffNotes,
                    'plan_steps' => [
                        "Step 1: Reassign {$peerDevice->asset_tag} ({$peerDevice->brand} {$peerDevice->model}) from {$peerEmployee->name} to {$underEmployee->name}",
                        "Step 2: Reassign {$underDevice->asset_tag} ({$underDevice->brand} {$underDevice->model}) from {$underEmployee->name} to {$peerEmployee->name}",
                    ],
                    'rationale' => $rationale,
                ];

                $pairKey = min($underEmployee->id, $peerEmployee->id).'-'.max($underEmployee->id, $peerEmployee->id);
                if (! isset($bestByPair[$pairKey]) || $this->compareCandidates($candidate, $bestByPair[$pairKey]) < 0) {
                    $bestByPair[$pairKey] = $candidate;
                }
            }
        }

        $candidates = array_values($bestByPair);
        usort($candidates, fn (array $a, array $b): int => $this->compareCandidates($a, $b));

        if (! $disjoint || $focusEmployeeId !== null) {
            return $candidates;
        }

        $selected = [];
        $usedEmployees = [];
        $usedDevices = [];

        foreach ($candidates as $candidate) {
            $empA = $candidate['employee_a']['id'];
            $empB = $candidate['employee_b']['id'];
            $devA = $candidate['device_a']['id'];
            $devB = $candidate['device_b']['id'];

            if (isset($usedEmployees[$empA]) || isset($usedEmployees[$empB]) || isset($usedDevices[$devA]) || isset($usedDevices[$devB])) {
                continue;
            }

            $usedEmployees[$empA] = true;
            $usedEmployees[$empB] = true;
            $usedDevices[$devA] = true;
            $usedDevices[$devB] = true;
            $selected[] = $candidate;
        }

        return $selected;
    }

    /**
     * Atomically execute a direct 2-way peer swap between two active compute custodians.
     *
     * @return array<string, mixed>
     */
    public function executePeerSwap(
        int $employeeAId,
        int $deviceAId,
        int $employeeBId,
        int $deviceBId,
        ?int $userId = null
    ): array {
        $result = DB::transaction(function () use ($employeeAId, $deviceAId, $employeeBId, $deviceBId, $userId): array {
            if ($employeeAId === $employeeBId) {
                throw new \InvalidArgumentException('Peer swap requires two different employees.');
            }

            if ($deviceAId === $deviceBId) {
                throw new \InvalidArgumentException('Peer swap requires two different devices.');
            }

            $now = now();
            $actorId = $userId ?? auth()->id();

            $employeeA = Employee::with('roleProfile')->findOrFail($employeeAId);
            $employeeB = Employee::with('roleProfile')->findOrFail($employeeBId);

            if ($employeeA->offboarded_at !== null || $employeeA->is_anonymized || $employeeB->offboarded_at !== null || $employeeB->is_anonymized) {
                throw new \InvalidArgumentException('Cannot execute peer swap involving offboarded or anonymized employees.');
            }

            $lockedIds = [$deviceAId, $deviceBId];
            sort($lockedIds);
            $lockedDevices = Device::whereIn('id', $lockedIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');

            $deviceA = $lockedDevices->get($deviceAId);
            $deviceB = $lockedDevices->get($deviceBId);

            if (! $deviceA || ! $deviceB) {
                throw new \InvalidArgumentException('One or both swap devices could not be found.');
            }

            foreach ([$deviceA, $deviceB] as $device) {
                if (! $device->isComputeDevice()) {
                    throw new \InvalidArgumentException("Device {$device->asset_tag} is not a compute unit eligible for peer swap.");
                }
                if (in_array($device->status, ['retired', 'in_repair'], true) || in_array(strtolower((string) ($device->condition ?? '')), ['poor', 'needs_repair', 'retired', 'degraded'], true)) {
                    throw new \InvalidArgumentException("Device {$device->asset_tag} is not in healthy deployable condition for peer swap.");
                }
            }

            $assignmentA = Assignment::where('device_id', $deviceAId)
                ->where('employee_id', $employeeAId)
                ->whereNull('unassigned_at')
                ->first();

            if (! $assignmentA) {
                throw new \InvalidArgumentException("Device {$deviceA->asset_tag} is not actively assigned to {$employeeA->name}.");
            }

            $assignmentB = Assignment::where('device_id', $deviceBId)
                ->where('employee_id', $employeeBId)
                ->whereNull('unassigned_at')
                ->first();

            if (! $assignmentB) {
                throw new \InvalidArgumentException("Device {$deviceB->asset_tag} is not actively assigned to {$employeeB->name}.");
            }

            $fromStageA = $deviceA->lifecycle_stage ?: 'deployment';
            $fromStageB = $deviceB->lifecycle_stage ?: 'deployment';

            // Close BOTH active assignments before creating replacements to satisfy partial unique device index.
            $assignmentA->update(['unassigned_at' => $now]);
            $assignmentB->update(['unassigned_at' => $now]);

            $scoreAOnDeviceB = $this->computeAssignmentScore($employeeA, $deviceB);
            $scoreBOnDeviceA = $this->computeAssignmentScore($employeeB, $deviceA);

            $deviceA->update([
                'status' => 'assigned',
                'lifecycle_stage' => 'deployment',
            ]);

            $deviceB->update([
                'status' => 'assigned',
                'lifecycle_stage' => 'deployment',
            ]);

            $newAssignmentA = Assignment::create([
                'device_id' => $deviceBId,
                'employee_id' => $employeeAId,
                'assigned_at' => $now,
                'unassigned_at' => null,
                'match_score' => $scoreAOnDeviceB,
                'assignment_source' => 'ai_recommended',
                'checked_out_by_user_id' => $actorId,
            ]);

            $newAssignmentB = Assignment::create([
                'device_id' => $deviceAId,
                'employee_id' => $employeeBId,
                'assigned_at' => $now,
                'unassigned_at' => null,
                'match_score' => $scoreBOnDeviceA,
                'assignment_source' => 'ai_recommended',
                'checked_out_by_user_id' => $actorId,
            ]);

            $capexAvoidedFormatted = number_format($this->scorer->estimateDeviceValuePhp($deviceB), 2);

            LifecycleEvent::create([
                'device_id' => $deviceBId,
                'from_stage' => $fromStageB,
                'to_stage' => 'deployment',
                'changed_by_user_id' => $actorId,
                'notes' => "Direct peer swap from {$employeeB->name} to {$employeeA->name} in exchange for {$deviceA->asset_tag} (CapEx Avoided: ₱{$capexAvoidedFormatted}).",
            ]);

            LifecycleEvent::create([
                'device_id' => $deviceAId,
                'from_stage' => $fromStageA,
                'to_stage' => 'deployment',
                'changed_by_user_id' => $actorId,
                'notes' => "Direct peer swap from {$employeeA->name} to {$employeeB->name} in exchange for {$deviceB->asset_tag}.",
            ]);

            AuditLogService::record(
                category: 'custody',
                action: 'custody.peer_swap_executed',
                summary: "Direct peer swap: {$employeeA->name} received {$deviceB->asset_tag} and {$employeeB->name} received {$deviceA->asset_tag}",
                subject: $deviceB,
                subjectLabel: "{$deviceB->asset_tag} ({$deviceB->brand} {$deviceB->model})",
                metadata: [
                    'employee_a_id' => $employeeAId,
                    'employee_a_name' => $employeeA->name,
                    'device_a_id' => $deviceAId,
                    'device_a_asset_tag' => $deviceA->asset_tag,
                    'employee_b_id' => $employeeBId,
                    'employee_b_name' => $employeeB->name,
                    'device_b_id' => $deviceBId,
                    'device_b_asset_tag' => $deviceB->asset_tag,
                    'employee_a_new_score' => $scoreAOnDeviceB,
                    'employee_b_new_score' => $scoreBOnDeviceA,
                ],
            );

            return [
                'success' => true,
                'employee_a' => $employeeA,
                'employee_b' => $employeeB,
                'device_a' => $deviceA->fresh(),
                'device_b' => $deviceB->fresh(),
                'employee_a_assignment' => $newAssignmentA,
                'employee_b_assignment' => $newAssignmentB,
            ];
        });

        Cache::forget('itfleet:itam:mismatches');

        return $result;
    }

    /**
     * @param  array<string, mixed>|null  $focusRequirements
     * @return array<string, mixed>
     */
    private function resolveRequirements(Employee $employee, ?int $focusEmployeeId, ?array $focusRequirements): array
    {
        if ($focusEmployeeId !== null && (int) $employee->id === $focusEmployeeId && $focusRequirements !== null && $this->scorer->hasRequirements($focusRequirements)) {
            return $focusRequirements;
        }

        $profile = $employee->roleProfile;
        if (! $profile) {
            return [];
        }

        return [
            'min_cpu_tier' => $profile->min_cpu_tier,
            'min_ram_gb' => $profile->min_ram_gb,
            'min_storage_gb' => $profile->min_storage_gb,
            'requires_gpu' => (bool) $profile->requires_gpu,
            'min_gpu_tier' => $profile->min_gpu_tier ?? 'none',
            'portability_required' => (bool) $profile->portability_required,
        ];
    }

    private function computeAssignmentScore(Employee $employee, Device $device): float
    {
        $profile = $employee->roleProfile;
        if (! $profile) {
            return 0.85;
        }

        $eval = $this->scorer->evaluateDevice($device, [
            'min_cpu_tier' => $profile->min_cpu_tier,
            'min_ram_gb' => $profile->min_ram_gb,
            'min_storage_gb' => $profile->min_storage_gb,
            'requires_gpu' => (bool) $profile->requires_gpu,
            'min_gpu_tier' => $profile->min_gpu_tier ?? 'none',
            'portability_required' => (bool) $profile->portability_required,
        ], false);

        return $eval['score'];
    }

    /**
     * @param  array<string, mixed>  $a
     * @param  array<string, mixed>  $b
     */
    private function compareCandidates(array $a, array $b): int
    {
        if (abs($b['feasibility_score'] - $a['feasibility_score']) >= 0.001) {
            return $b['feasibility_score'] <=> $a['feasibility_score'];
        }

        if (abs($b['net_score_gain'] - $a['net_score_gain']) >= 0.001) {
            return $b['net_score_gain'] <=> $a['net_score_gain'];
        }

        return $b['capex_saved_php'] <=> $a['capex_saved_php'];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatEmployeeSummary(Employee $employee): array
    {
        $profile = $employee->roleProfile;

        return [
            'id' => $employee->id,
            'name' => $employee->name,
            'department' => $employee->department,
            'location' => $employee->location,
            'role_profile' => $profile ? [
                'id' => $profile->id,
                'name' => $profile->name,
                'min_cpu_tier' => $profile->min_cpu_tier,
                'min_ram_gb' => $profile->min_ram_gb,
                'min_storage_gb' => $profile->min_storage_gb,
                'requires_gpu' => (bool) $profile->requires_gpu,
                'portability_required' => (bool) $profile->portability_required,
            ] : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatDeviceSummary(Device $device): array
    {
        return [
            'id' => $device->id,
            'asset_tag' => $device->asset_tag,
            'brand' => $device->brand,
            'model' => $device->model,
            'device_type' => $device->device_type,
            'cpu' => $device->cpu,
            'cpu_tier' => $device->cpu_tier,
            'ram_gb' => $device->ram_gb,
            'storage_gb' => $device->storage_gb,
            'storage_type' => $device->storage_type,
            'gpu' => $device->gpu,
            'gpu_tier' => $device->gpu_tier,
            'condition' => $device->condition,
            'location' => $device->location,
            'image_clip_url' => $device->image_clip_url,
            'image_url' => $device->image_url,
        ];
    }
}
