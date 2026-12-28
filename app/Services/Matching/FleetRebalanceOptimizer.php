<?php

namespace App\Services\Matching;

use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Services\AuditLogService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class FleetRebalanceOptimizer
{
    private const MAX_SOLVER_EMPLOYEES = 150;

    private const MAX_UTILITY = 220.0;

    private const STAY_STABILITY_BONUS = 14.0;

    private const SAME_LOCATION_BONUS = 4.0;

    private const STOCKROOM_PREFERENCE_BONUS = 2.0;

    private const FORBIDDEN_COST = 1000000.0;

    private const MIN_CHAIN_NET_GAIN = 0.12;

    public function __construct(
        private readonly DeviceScoringEngine $scorer,
        private readonly WorkloadProfileResolver $workloadResolver = new WorkloadProfileResolver
    ) {}

    /**
     * Compute a globally optimal fleet-wide hardware rebalancing plan using the
     * Hungarian (shortest-augmenting-path Kuhn-Munkres) bipartite assignment algorithm,
     * decomposed into executable cycles (2-way/3-way+ rotations) and stockroom cascades.
     *
     * @return array<string, mixed>
     */
    public function optimizeFleet(bool $includeStockroom = true): array
    {
        $activeAssignments = Assignment::with(['device', 'employee.roleProfile'])
            ->whereNull('unassigned_at')
            ->get();

        $participants = [];
        $assignedDeviceIds = [];

        foreach ($activeAssignments as $assignment) {
            $employee = $assignment->employee;
            $device = $assignment->device;

            if (! $employee || ! $employee->roleProfile || ! $device || ! $device->isComputeDevice()) {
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

            $requirements = $this->workloadResolver->requirementsFromRoleProfile($employee->roleProfile);
            $eval = $this->scorer->evaluateDevice($device, $requirements, false);

            $participants[$employee->id] = [
                'employee' => $employee,
                'device' => $device,
                'requirements' => $requirements,
                'eval' => $eval,
                'value' => $this->scorer->estimateDeviceValuePhp($device),
            ];
            $assignedDeviceIds[$device->id] = $employee->id;
        }

        if (count($participants) === 0) {
            return $this->emptyPlan();
        }

        $participantList = array_values($participants);

        // Keep solver bounded and fast even on very large fleets by prioritizing mismatched and surplus custodians.
        if (count($participantList) > self::MAX_SOLVER_EMPLOYEES) {
            usort($participantList, function (array $a, array $b): int {
                $prioA = ($a['eval']['is_mismatch'] ? 2 : 0) + $a['eval']['deficit_score'] + $a['eval']['waste_index'];
                $prioB = ($b['eval']['is_mismatch'] ? 2 : 0) + $b['eval']['deficit_score'] + $b['eval']['waste_index'];

                return $prioB <=> $prioA;
            });
            $participantList = array_slice($participantList, 0, self::MAX_SOLVER_EMPLOYEES);
        }

        // Build column device pool: all participant devices + optionally healthy available stockroom devices.
        $devices = [];
        $deviceIndexById = [];
        $currentDeviceHolderById = [];

        foreach ($participantList as $idx => $p) {
            $dev = $p['device'];
            $deviceIndexById[$dev->id] = count($devices);
            $currentDeviceHolderById[$dev->id] = $idx;
            $devices[] = [
                'device' => $dev,
                'is_stockroom' => false,
                'holder_index' => $idx,
                'value' => $p['value'],
            ];
        }

        if ($includeStockroom) {
            $stockroomDevices = Device::available()
                ->compute()
                ->whereNotIn('condition', ['poor', 'needs_repair', 'retired', 'degraded'])
                ->get();

            foreach ($stockroomDevices as $stockDev) {
                if (isset($deviceIndexById[$stockDev->id])) {
                    continue;
                }
                $deviceIndexById[$stockDev->id] = count($devices);
                $devices[] = [
                    'device' => $stockDev,
                    'is_stockroom' => true,
                    'holder_index' => null,
                    'value' => $this->scorer->estimateDeviceValuePhp($stockDev),
                ];
            }
        }

        $n = count($participantList);
        $m = count($devices);

        if ($n < 2 && $m <= $n) {
            return $this->emptyPlan();
        }

        // Build 1-indexed cost matrix C[1..n][1..m] and cache evaluations.
        $cost = [];
        $evalCache = [];

        for ($i = 0; $i < $n; $i++) {
            $p = $participantList[$i];
            $emp = $p['employee'];
            $currentDev = $p['device'];
            $currentEval = $p['eval'];
            $reqs = $p['requirements'];
            $empLoc = trim((string) ($emp->location ?: $currentDev->location ?: ''));

            $row = [];
            for ($j = 0; $j < $m; $j++) {
                $devEntry = $devices[$j];
                $dev = $devEntry['device'];

                if ($dev->id === $currentDev->id) {
                    $evalCache[$i][$j] = $currentEval;
                    $utility = $this->computeUtility($currentEval, true) + self::STAY_STABILITY_BONUS;
                    $row[$j + 1] = max(0.0, self::MAX_UTILITY - $utility);

                    continue;
                }

                $candEval = $this->scorer->evaluateDevice($dev, $reqs, false);
                $evalCache[$i][$j] = $candEval;

                $isEligible = ! $candEval['disqualified']
                    && $candEval['score'] >= DeviceScoringEngine::MATCH_THRESHOLD
                    && $candEval['deficit_score'] <= max(PeerSwapEngine::MAX_DONOR_POST_DEFICIT, $currentEval['deficit_score']);

                if (! $isEligible) {
                    $row[$j + 1] = self::FORBIDDEN_COST;

                    continue;
                }

                $utility = $this->computeUtility($candEval, false);
                $devLoc = trim((string) ($dev->location ?: ''));
                if ($empLoc !== '' && $devLoc !== '' && strtolower($empLoc) === strtolower($devLoc)) {
                    $utility += self::SAME_LOCATION_BONUS;
                }
                if ($devEntry['is_stockroom']) {
                    $utility += self::STOCKROOM_PREFERENCE_BONUS;
                }

                $row[$j + 1] = max(0.0, self::MAX_UTILITY - $utility);
            }
            $cost[$i + 1] = $row;
        }

        // Solve exact global minimum-cost bipartite matching.
        $assignmentColForRow = $this->solveHungarian($cost, $n, $m);

        // Identify all employees whose assigned device changed.
        $movedRows = [];
        for ($i = 0; $i < $n; $i++) {
            $assignedCol0 = ($assignmentColForRow[$i + 1] ?? ($i + 1)) - 1;
            if ($assignedCol0 < 0 || $assignedCol0 >= $m) {
                continue;
            }
            $targetDev = $devices[$assignedCol0]['device'];
            if ($targetDev->id !== $participantList[$i]['device']->id) {
                $movedRows[$i] = $assignedCol0;
            }
        }

        // Decompose optimal moves into independent executable cycles & open cascade chains.
        $chains = $this->decomposeIntoChains($movedRows, $participantList, $devices, $evalCache);

        $avgBefore = round(array_sum(array_map(fn (array $p): float => (float) $p['eval']['score'], $participantList)) / $n, 3);
        $mismatchesBefore = count(array_filter($participantList, fn (array $p): bool => (bool) $p['eval']['is_mismatch']));

        // Compute projected fleet stats applying only accepted chains.
        $acceptedRowTarget = [];
        foreach ($chains as $chain) {
            foreach ($chain['moves'] as $move) {
                $acceptedRowTarget[$move['employee_id']] = $move['to_device_id'];
            }
        }

        $afterScoreSum = 0.0;
        $mismatchesAfter = 0;
        for ($i = 0; $i < $n; $i++) {
            $empId = $participantList[$i]['employee']->id;
            if (isset($acceptedRowTarget[$empId])) {
                $targetCol = $deviceIndexById[$acceptedRowTarget[$empId]];
                $afterEval = $evalCache[$i][$targetCol];
            } else {
                $afterEval = $participantList[$i]['eval'];
            }
            $afterScoreSum += (float) $afterEval['score'];
            if ($afterEval['is_mismatch']) {
                $mismatchesAfter++;
            }
        }

        $avgAfter = round($afterScoreSum / $n, 3);

        $rotationCount = count(array_filter($chains, fn (array $c): bool => $c['type'] === 'rotation_cycle'));
        $peerSwapCount = count(array_filter($chains, fn (array $c): bool => $c['type'] === 'peer_swap'));
        $bridgeCount = count(array_filter($chains, fn (array $c): bool => $c['type'] === 'bridge_cascade'));
        $stockroomCount = count(array_filter($chains, fn (array $c): bool => $c['type'] === 'stockroom_deploy'));

        return [
            'total_evaluated_employees' => $n,
            'total_moves' => array_sum(array_map(fn (array $c): int => (int) $c['moves_count'], $chains)),
            'chains_count' => count($chains),
            'rotation_cycles_count' => $rotationCount,
            'peer_swaps_count' => $peerSwapCount,
            'bridge_cascades_count' => $bridgeCount,
            'stockroom_deploys_count' => $stockroomCount,
            'fleet_avg_score_before' => $avgBefore,
            'fleet_avg_score_after' => $avgAfter,
            'mismatches_before' => $mismatchesBefore,
            'mismatches_after' => $mismatchesAfter,
            'total_capex_saved_php' => round(array_sum(array_map(fn (array $c): float => (float) $c['capex_saved_php'], $chains)), 2),
            'chains' => $chains,
        ];
    }

    /**
     * Atomically execute any rebalance chain (2-way swap, 3+ way rotation cycle,
     * bridge cascade, or stockroom upgrade) in a single DB transaction.
     *
     * @param  array<int, array{employee_id: int, to_device_id: int}>  $moves
     * @return array<string, mixed>
     */
    public function executeRebalanceChain(array $moves, ?int $userId = null): array
    {
        if (empty($moves)) {
            throw new \InvalidArgumentException('Rebalance chain must contain at least one move.');
        }

        $result = DB::transaction(function () use ($moves, $userId): array {
            $now = now();
            $actorId = $userId ?? auth()->id();

            $employeeIds = [];
            $targetDeviceIds = [];
            foreach ($moves as $move) {
                $empId = (int) ($move['employee_id'] ?? 0);
                $devId = (int) ($move['to_device_id'] ?? 0);
                if ($empId <= 0 || $devId <= 0) {
                    throw new \InvalidArgumentException('Each rebalance move requires valid employee_id and to_device_id.');
                }
                if (isset($employeeIds[$empId])) {
                    throw new \InvalidArgumentException('Duplicate employee detected in rebalance chain.');
                }
                if (isset($targetDeviceIds[$devId])) {
                    throw new \InvalidArgumentException('Duplicate target device detected in rebalance chain.');
                }
                $employeeIds[$empId] = true;
                $targetDeviceIds[$devId] = true;
            }

            $empIdList = array_keys($employeeIds);
            $employees = Employee::with('roleProfile')->whereIn('id', $empIdList)->get()->keyBy('id');
            if ($employees->count() !== count($empIdList)) {
                throw new \InvalidArgumentException('One or more employees in the rebalance chain could not be found.');
            }

            foreach ($employees as $employee) {
                if ($employee->offboarded_at !== null || $employee->is_anonymized) {
                    throw new \InvalidArgumentException("Cannot rebalance hardware involving offboarded or anonymized employee {$employee->name}.");
                }
            }

            // Find all active compute assignments currently held by participating employees.
            $existingAssignments = Assignment::with('device')
                ->whereIn('employee_id', $empIdList)
                ->whereNull('unassigned_at')
                ->whereHas('device', fn ($q) => $q->compute())
                ->get();

            $allDeviceIds = array_keys($targetDeviceIds);
            foreach ($existingAssignments as $existing) {
                if ($existing->device_id) {
                    $allDeviceIds[] = (int) $existing->device_id;
                }
            }
            $allDeviceIds = array_values(array_unique($allDeviceIds));
            sort($allDeviceIds);

            $lockedDevices = Device::whereIn('id', $allDeviceIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            // Verify every target device is a healthy compute unit and either available or currently held by a participant.
            $activeAssignmentsForTargets = Assignment::whereIn('device_id', array_keys($targetDeviceIds))
                ->whereNull('unassigned_at')
                ->get()
                ->keyBy('device_id');

            foreach (array_keys($targetDeviceIds) as $targetDevId) {
                $device = $lockedDevices->get($targetDevId);
                if (! $device || ! $device->isComputeDevice()) {
                    throw new \InvalidArgumentException("Target device ID {$targetDevId} is not an eligible compute unit.");
                }
                if (in_array($device->status, ['retired', 'in_repair'], true) || in_array(strtolower((string) ($device->condition ?? '')), ['poor', 'needs_repair', 'retired', 'degraded'], true)) {
                    throw new \InvalidArgumentException("Target device {$device->asset_tag} is not in healthy deployable condition.");
                }

                $currentHolderAssignment = $activeAssignmentsForTargets->get($targetDevId);
                if ($currentHolderAssignment) {
                    if (! isset($employeeIds[(int) $currentHolderAssignment->employee_id])) {
                        throw new \InvalidArgumentException("Target device {$device->asset_tag} is currently assigned to an employee outside this rebalance chain.");
                    }
                } elseif ($device->status !== 'available') {
                    throw new \InvalidArgumentException("Target device {$device->asset_tag} is not available in stockroom.");
                }
            }

            // Record previous holders & stages before mutating.
            $previousStages = [];
            foreach ($lockedDevices as $devId => $dev) {
                $previousStages[$devId] = $dev->lifecycle_stage ?: 'deployment';
            }

            $previousHolderNameByDevice = [];
            foreach ($existingAssignments as $existing) {
                $holder = $employees->get($existing->employee_id);
                if ($holder) {
                    $previousHolderNameByDevice[(int) $existing->device_id] = $holder->name;
                }
            }

            // Close ALL outgoing active assignments FIRST to respect partial unique index on (device_id) WHERE unassigned_at IS NULL.
            foreach ($existingAssignments as $existing) {
                $existing->update(['unassigned_at' => $now]);
            }

            $createdAssignments = [];
            $movedSummaries = [];
            $capexAvoidedTotal = 0.0;

            foreach ($moves as $move) {
                $empId = (int) $move['employee_id'];
                $devId = (int) $move['to_device_id'];
                $employee = $employees->get($empId);
                $device = $lockedDevices->get($devId);

                $matchScore = 0.85;
                if ($employee->roleProfile) {
                    $reqs = $this->workloadResolver->requirementsFromRoleProfile($employee->roleProfile);
                    $eval = $this->scorer->evaluateDevice($device, $reqs, false);
                    $matchScore = $eval['score'];
                }

                $device->update([
                    'status' => 'assigned',
                    'lifecycle_stage' => 'deployment',
                ]);

                $assignment = Assignment::create([
                    'device_id' => $devId,
                    'employee_id' => $empId,
                    'assigned_at' => $now,
                    'unassigned_at' => null,
                    'match_score' => $matchScore,
                    'assignment_source' => 'ai_recommended',
                    'checked_out_by_user_id' => $actorId,
                ]);

                $fromSource = isset($previousHolderNameByDevice[$devId])
                    ? "reallocated from {$previousHolderNameByDevice[$devId]}"
                    : 'deployed from stockroom';

                $movesCount = count($moves);
                LifecycleEvent::create([
                    'device_id' => $devId,
                    'from_stage' => $previousStages[$devId] ?? 'deployment',
                    'to_stage' => 'deployment',
                    'changed_by_user_id' => $actorId,
                    'notes' => "Fleet Rebalance Chain ({$movesCount} moves): {$device->asset_tag} {$fromSource} to {$employee->name}.",
                ]);

                $createdAssignments[] = $assignment;
                $capexAvoidedTotal += $this->scorer->estimateDeviceValuePhp($device);
                $movedSummaries[] = "{$employee->name} ← {$device->asset_tag}";
            }

            // Reclaim any devices previously held by participating employees that were not reassigned inside the chain.
            $releasedDevices = [];
            foreach ($existingAssignments as $existing) {
                $oldDevId = (int) $existing->device_id;
                if (isset($targetDeviceIds[$oldDevId])) {
                    continue;
                }

                $oldDevice = $lockedDevices->get($oldDevId);
                if (! $oldDevice) {
                    continue;
                }

                $oldDevice->update([
                    'status' => 'available',
                    'lifecycle_stage' => 'reclaimed',
                ]);

                $prevHolderName = $previousHolderNameByDevice[$oldDevId] ?? 'previous custodian';
                LifecycleEvent::create([
                    'device_id' => $oldDevId,
                    'from_stage' => $previousStages[$oldDevId] ?? 'deployment',
                    'to_stage' => 'reclaimed',
                    'changed_by_user_id' => $actorId,
                    'notes' => "Released from {$prevHolderName} to stockroom during Fleet Rebalance Chain.",
                ]);

                $releasedDevices[] = $oldDevice->fresh();
            }

            $firstTargetDevice = $lockedDevices->get((int) $moves[0]['to_device_id']);
            AuditLogService::record(
                category: 'custody',
                action: 'custody.fleet_rebalance_executed',
                summary: sprintf(
                    'Fleet rebalance executed (%d moves): %s',
                    count($moves),
                    implode('; ', $movedSummaries)
                ),
                subject: $firstTargetDevice,
                subjectLabel: $firstTargetDevice
                    ? "{$firstTargetDevice->asset_tag} ({$firstTargetDevice->brand} {$firstTargetDevice->model})"
                    : 'Fleet Rebalance',
                metadata: [
                    'moves_count' => count($moves),
                    'moves' => array_map(fn (array $m): array => [
                        'employee_id' => (int) $m['employee_id'],
                        'to_device_id' => (int) $m['to_device_id'],
                    ], $moves),
                    'released_device_tags' => array_map(fn (Device $d): string => $d->asset_tag, $releasedDevices),
                    'capex_avoided_php' => round($capexAvoidedTotal, 2),
                ],
            );

            return [
                'success' => true,
                'moves_count' => count($moves),
                'assignments' => $createdAssignments,
                'released_devices' => $releasedDevices,
                'summary_moves' => $movedSummaries,
                'capex_avoided_php' => round($capexAvoidedTotal, 2),
            ];
        });

        Cache::forget('itfleet:itam:mismatches');

        return $result;
    }

    /**
     * Exact Hungarian / Kuhn-Munkres shortest-augmenting-path solver for rectangular cost matrices (n <= m).
     *
     * @param  array<int, array<int, float>>  $cost  1-indexed matrix [1..n][1..m]
     * @return array<int, int> Map of 1-indexed row => 1-indexed assigned column
     */
    private function solveHungarian(array $cost, int $n, int $m): array
    {
        $u = array_fill(0, $n + 1, 0.0);
        $v = array_fill(0, $m + 1, 0.0);
        $p = array_fill(0, $m + 1, 0);
        $way = array_fill(0, $m + 1, 0);

        for ($i = 1; $i <= $n; $i++) {
            $p[0] = $i;
            $j0 = 0;
            $minv = array_fill(0, $m + 1, INF);
            $used = array_fill(0, $m + 1, false);

            do {
                $used[$j0] = true;
                $i0 = $p[$j0];
                $delta = INF;
                $j1 = 0;

                for ($j = 1; $j <= $m; $j++) {
                    if (! $used[$j]) {
                        $cur = $cost[$i0][$j] - $u[$i0] - $v[$j];
                        if ($cur < $minv[$j]) {
                            $minv[$j] = $cur;
                            $way[$j] = $j0;
                        }
                        if ($minv[$j] < $delta) {
                            $delta = $minv[$j];
                            $j1 = $j;
                        }
                    }
                }

                for ($j = 0; $j <= $m; $j++) {
                    if ($used[$j]) {
                        $u[$p[$j]] += $delta;
                        $v[$j] -= $delta;
                    } else {
                        $minv[$j] -= $delta;
                    }
                }

                $j0 = $j1;
            } while ($p[$j0] !== 0);

            do {
                $j1 = $way[$j0];
                $p[$j0] = $p[$j1];
                $j0 = $j1;
            } while ($j0 !== 0);
        }

        $rowToCol = [];
        for ($j = 1; $j <= $m; $j++) {
            if ($p[$j] > 0) {
                $rowToCol[$p[$j]] = $j;
            }
        }

        return $rowToCol;
    }

    /**
     * Decompose the optimal permutation into disjoint cycles (2-way / 3+ way rotations)
     * and open paths starting from stockroom units.
     *
     * @param  array<int, int>  $movedRows  rowIndex => targetColIndex
     * @param  array<int, array<string, mixed>>  $participantList
     * @param  array<int, array<string, mixed>>  $devices
     * @param  array<int, array<int, array<string, mixed>>>  $evalCache
     * @return array<int, array<string, mixed>>
     */
    private function decomposeIntoChains(
        array $movedRows,
        array $participantList,
        array $devices,
        array $evalCache
    ): array {
        if (empty($movedRows)) {
            return [];
        }

        // Build incoming pointer: if row i takes device currently held by row h, then h feeds i (h -> i).
        $nextRow = [];
        $hasIncoming = [];
        foreach ($movedRows as $rowIdx => $targetCol) {
            $holderIdx = $devices[$targetCol]['holder_index'];
            if ($holderIdx !== null && isset($movedRows[$holderIdx])) {
                $nextRow[$holderIdx] = $rowIdx;
                $hasIncoming[$rowIdx] = true;
            }
        }

        $visited = [];
        $rawChains = [];

        // 1. Open paths (started by a stockroom unit: rows with no incoming peer edge).
        foreach (array_keys($movedRows) as $rowIdx) {
            if (isset($visited[$rowIdx]) || isset($hasIncoming[$rowIdx])) {
                continue;
            }

            $orderedRows = [];
            $cur = $rowIdx;
            while ($cur !== null && ! isset($visited[$cur])) {
                $visited[$cur] = true;
                $orderedRows[] = $cur;
                $cur = $nextRow[$cur] ?? null;
            }

            $rawChains[] = ['is_cycle' => false, 'rows' => $orderedRows];
        }

        // 2. Closed cycles (every remaining unvisited moving row is part of a cycle).
        foreach (array_keys($movedRows) as $rowIdx) {
            if (isset($visited[$rowIdx])) {
                continue;
            }

            $orderedRows = [];
            $cur = $rowIdx;
            while ($cur !== null && ! isset($visited[$cur])) {
                $visited[$cur] = true;
                $orderedRows[] = $cur;
                $cur = $nextRow[$cur] ?? null;
            }

            $rawChains[] = ['is_cycle' => true, 'rows' => $orderedRows];
        }

        $chains = [];
        foreach ($rawChains as $raw) {
            $rows = $raw['rows'];
            $isCycle = $raw['is_cycle'];
            $moves = [];
            $netScoreGain = 0.0;
            $deficitReduction = 0.0;
            $wasteReduction = 0.0;
            $capexSaved = 0.0;
            $stockroomUnitsUsed = 0;
            $sameLocationAll = true;
            $planSteps = [];

            foreach ($rows as $idx => $r) {
                $p = $participantList[$r];
                $emp = $p['employee'];
                $fromDev = $p['device'];
                $targetCol = $movedRows[$r];
                $targetEntry = $devices[$targetCol];
                $toDev = $targetEntry['device'];
                $beforeEval = $p['eval'];
                $afterEval = $evalCache[$r][$targetCol];

                $holderIdx = $targetEntry['holder_index'];
                $fromEmployee = $holderIdx !== null ? $participantList[$holderIdx]['employee'] : null;

                if ($targetEntry['is_stockroom']) {
                    $stockroomUnitsUsed++;
                }

                $netScoreGain += ($afterEval['score'] - $beforeEval['score']);
                $deficitReduction += max(0.0, $beforeEval['deficit_score'] - $afterEval['deficit_score']);
                $wasteReduction += max(0.0, $beforeEval['waste_index'] - $afterEval['waste_index']);

                if ($beforeEval['deficit_score'] > $afterEval['deficit_score']) {
                    $capexSaved += $targetEntry['value'];
                }

                $empLoc = trim((string) ($emp->location ?: $fromDev->location ?: ''));
                $devLoc = trim((string) ($toDev->location ?: ''));
                if ($empLoc !== '' && $devLoc !== '' && strtolower($empLoc) !== strtolower($devLoc)) {
                    $sameLocationAll = false;
                }

                $stepNum = $idx + 1;
                $originDesc = $fromEmployee ? "from {$fromEmployee->name}" : 'from Stockroom';
                $planSteps[] = "Step {$stepNum}: Assign {$toDev->asset_tag} ({$toDev->brand} {$toDev->model}) {$originDesc} to {$emp->name}";

                $moves[] = [
                    'employee_id' => $emp->id,
                    'employee' => [
                        'id' => $emp->id,
                        'name' => $emp->name,
                        'department' => $emp->department,
                        'location' => $emp->location,
                        'role_profile_name' => $emp->roleProfile?->name,
                    ],
                    'from_device_id' => $fromDev->id,
                    'from_device' => $this->formatDevice($fromDev),
                    'to_device_id' => $toDev->id,
                    'to_device' => $this->formatDevice($toDev),
                    'source_type' => $targetEntry['is_stockroom'] ? 'stockroom' : 'peer',
                    'from_employee_id' => $fromEmployee?->id,
                    'from_employee_name' => $fromEmployee?->name,
                    'before_score' => round($beforeEval['score'], 3),
                    'after_score' => round($afterEval['score'], 3),
                    'before_deficit' => round($beforeEval['deficit_score'], 3),
                    'after_deficit' => round($afterEval['deficit_score'], 3),
                    'before_waste' => round($beforeEval['waste_index'], 3),
                    'after_waste' => round($afterEval['waste_index'], 3),
                ];
            }

            $netScoreGain = round($netScoreGain, 3);
            if ($netScoreGain < self::MIN_CHAIN_NET_GAIN) {
                continue;
            }

            $count = count($moves);
            if ($isCycle && $count >= 3) {
                $type = 'rotation_cycle';
                $typeLabel = "{$count}-Way Rotation Cycle";
            } elseif ($isCycle && $count === 2) {
                $type = 'peer_swap';
                $typeLabel = 'Direct 2-Way Peer Swap';
            } elseif ($count >= 2) {
                $type = 'bridge_cascade';
                $typeLabel = "{$count}-Step Bridge Cascade";
            } else {
                $type = 'stockroom_deploy';
                $typeLabel = 'Stockroom Upgrade';
            }

            $releasedToStockroom = null;
            if (! $isCycle) {
                $lastRow = $rows[$count - 1];
                $releasedDev = $participantList[$lastRow]['device'];
                $releasedToStockroom = $this->formatDevice($releasedDev);
                $planSteps[] = "Final: Return {$releasedDev->asset_tag} ({$releasedDev->brand} {$releasedDev->model}) to Stockroom";
            }

            if ($capexSaved <= 0.0) {
                $capexSaved = max(array_map(fn (int $r): float => (float) $devices[$movedRows[$r]]['value'], $rows));
            }

            $participantsText = implode(' → ', array_map(fn (array $m): string => $m['employee']['name'], $moves));
            if ($isCycle) {
                $participantsText .= ' → '.$moves[0]['employee']['name'];
            }

            $chains[] = [
                'chain_id' => substr(md5(json_encode(array_map(fn (array $m): array => [$m['employee_id'], $m['to_device_id']], $moves))), 0, 10),
                'type' => $type,
                'type_label' => $typeLabel,
                'is_cycle' => $isCycle,
                'moves_count' => $count,
                'stockroom_units_used' => $stockroomUnitsUsed,
                'net_score_gain' => $netScoreGain,
                'deficit_reduction' => round($deficitReduction, 3),
                'waste_reduction' => round($wasteReduction, 3),
                'capex_saved_php' => round($capexSaved, 2),
                'same_location' => $sameLocationAll,
                'participants_flow' => $participantsText,
                'moves' => $moves,
                'released_to_stockroom' => $releasedToStockroom,
                'plan_steps' => $planSteps,
                'summary' => sprintf(
                    '%s across %d employee(s) (%s): +%d%% net fleet fit, -%d%% deficit, -%d%% waste, avoiding ~₱%s CapEx.',
                    $typeLabel,
                    $count,
                    $participantsText,
                    (int) round($netScoreGain * 100),
                    (int) round($deficitReduction * 100),
                    (int) round($wasteReduction * 100),
                    number_format($capexSaved, 0)
                ),
            ];
        }

        // Prioritize multi-way rotations & highest net gain first.
        usort($chains, function (array $a, array $b): int {
            $typeWeight = ['rotation_cycle' => 4, 'peer_swap' => 3, 'bridge_cascade' => 2, 'stockroom_deploy' => 1];
            $wA = $typeWeight[$a['type']] ?? 0;
            $wB = $typeWeight[$b['type']] ?? 0;
            if ($wA !== $wB) {
                return $wB <=> $wA;
            }

            if (abs($b['net_score_gain'] - $a['net_score_gain']) >= 0.001) {
                return $b['net_score_gain'] <=> $a['net_score_gain'];
            }

            return $b['capex_saved_php'] <=> $a['capex_saved_php'];
        });

        return $chains;
    }

    /**
     * @param  array<string, mixed>  $eval
     */
    private function computeUtility(array $eval, bool $isCurrent): float
    {
        if ($eval['disqualified']) {
            return $isCurrent ? -120.0 : -10000.0;
        }

        return ($eval['score'] * 100.0)
            - ($eval['deficit_score'] * 55.0)
            - ($eval['waste_index'] * 28.0);
    }

    /**
     * @return array<string, mixed>
     */
    private function emptyPlan(): array
    {
        return [
            'total_evaluated_employees' => 0,
            'total_moves' => 0,
            'chains_count' => 0,
            'rotation_cycles_count' => 0,
            'peer_swaps_count' => 0,
            'bridge_cascades_count' => 0,
            'stockroom_deploys_count' => 0,
            'fleet_avg_score_before' => 0.0,
            'fleet_avg_score_after' => 0.0,
            'mismatches_before' => 0,
            'mismatches_after' => 0,
            'total_capex_saved_php' => 0.0,
            'chains' => [],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatDevice(Device $device): array
    {
        return [
            'id' => $device->id,
            'asset_tag' => $device->asset_tag,
            'brand' => $device->brand,
            'model' => $device->model,
            'device_type' => $device->device_type,
            'cpu_tier' => $device->cpu_tier,
            'ram_gb' => $device->ram_gb,
            'storage_gb' => $device->storage_gb,
            'storage_type' => $device->storage_type,
            'gpu_tier' => $device->gpu_tier,
            'location' => $device->location,
        ];
    }
}
