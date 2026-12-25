<?php

namespace App\Services\Sam;

use App\Models\Device;
use App\Models\SoftwareLicense;
use App\Services\Discovery\CatalogNormalizer;

class LicenseComplianceService
{
    public function __construct(
        private readonly CatalogNormalizer $normalizer,
    ) {}

    /**
     * Reconcile entitled software licenses against active assignments and discovered installed apps.
     *
     * @return array{
     *   over_allocated_count: int,
     *   under_utilized_count: int,
     *   total_true_up_deficit: int,
     *   estimated_true_up_cost_php: float,
     *   untracked_apps_count: int,
     *   licenses: list<array<string, mixed>>,
     *   untracked_software: list<array<string, mixed>>
     * }
     */
    public function evaluateFleetCompliance(): array
    {
        $licenses = SoftwareLicense::with(['activeAssignments'])
            ->withCount('activeAssignments')
            ->where('status', 'active')
            ->orderBy('name')
            ->get();

        $devices = Device::query()
            ->with('activeAssignment:id,device_id,employee_id')
            ->where('status', '!=', 'retired')
            ->whereNotNull('software_info')
            ->get(['id', 'asset_tag', 'brand', 'model', 'software_info']);

        /** @var array<string, array{display: string, device_ids: array<int, true>, devices: list<array<string, mixed>>}> $discoveredByApp */
        $discoveredByApp = [];

        foreach ($devices as $device) {
            $softwareInfo = is_array($device->software_info) ? $device->software_info : [];
            $installedApps = is_array($softwareInfo['installed_apps'] ?? null) ? $softwareInfo['installed_apps'] : [];

            foreach ($installedApps as $app) {
                $rawName = is_array($app) ? (string) ($app['name'] ?? '') : (string) $app;
                $rawName = trim($rawName);
                if ($rawName === '') {
                    continue;
                }

                $normalized = $this->normalizer->normalizeSoftwareName($rawName);
                $key = mb_strtolower($normalized);

                if (! isset($discoveredByApp[$key])) {
                    $discoveredByApp[$key] = [
                        'display' => $normalized,
                        'device_ids' => [],
                        'devices' => [],
                    ];
                }

                if (! isset($discoveredByApp[$key]['device_ids'][$device->id])) {
                    $discoveredByApp[$key]['device_ids'][$device->id] = true;
                    $discoveredByApp[$key]['devices'][] = [
                        'id' => $device->id,
                        'asset_tag' => $device->asset_tag,
                        'label' => trim("{$device->brand} {$device->model}"),
                        'custodian_employee_id' => $device->activeAssignment?->employee_id,
                    ];
                }
            }
        }

        $matchedAppKeys = [];
        $licenseResults = [];
        $overAllocatedCount = 0;
        $underUtilizedCount = 0;
        $totalDeficit = 0;
        $totalTrueUpCost = 0.0;

        foreach ($licenses as $license) {
            $normLicenseName = mb_strtolower($this->normalizer->normalizeSoftwareName($license->name));
            $matchingDevices = [];

            foreach ($discoveredByApp as $appKey => $appData) {
                if ($this->softwareNamesMatch($normLicenseName, $appKey)) {
                    $matchedAppKeys[$appKey] = true;
                    foreach ($appData['devices'] as $dev) {
                        $matchingDevices[$dev['id']] = $dev;
                    }
                }
            }

            $entitled = (int) $license->total_seats;
            $allocated = (int) $license->active_assignments_count;
            $discovered = count($matchingDevices);
            $effective = max($allocated, $discovered);

            $assignedEmployeeIds = $license->activeAssignments
                ->pluck('employee_id')
                ->filter()
                ->flip()
                ->all();
            $assignedDeviceIds = $license->activeAssignments
                ->pluck('device_id')
                ->filter()
                ->flip()
                ->all();

            $unassignedInstallDevices = [];
            foreach ($matchingDevices as $dev) {
                $coveredByDevice = isset($assignedDeviceIds[$dev['id']]);
                $coveredByEmployee = $dev['custodian_employee_id'] !== null
                    && isset($assignedEmployeeIds[$dev['custodian_employee_id']]);

                if (! $coveredByDevice && ! $coveredByEmployee) {
                    $unassignedInstallDevices[] = [
                        'id' => $dev['id'],
                        'asset_tag' => $dev['asset_tag'],
                        'label' => $dev['label'],
                    ];
                }
            }

            $annualizedSeatCost = $license->billing_cycle === 'monthly'
                ? ((float) $license->cost_per_seat * 12)
                : (float) $license->cost_per_seat;

            $trueUpDeficit = 0;
            $estimatedTrueUpCost = 0.0;
            if ($effective > $entitled) {
                $complianceStatus = 'over_allocated';
                $trueUpDeficit = $effective - $entitled;
                $estimatedTrueUpCost = round($trueUpDeficit * $annualizedSeatCost, 2);
                $overAllocatedCount++;
                $totalDeficit += $trueUpDeficit;
                $totalTrueUpCost += $estimatedTrueUpCost;
            } elseif ($entitled > 0 && ($effective / $entitled) < 0.5) {
                $complianceStatus = 'under_utilized';
                $underUtilizedCount++;
            } else {
                $complianceStatus = 'compliant';
            }

            $licenseResults[] = [
                'license_id' => $license->id,
                'name' => $license->name,
                'vendor' => $license->vendor,
                'allocation_model' => $license->allocation_model ?: 'per_user',
                'entitled_seats' => $entitled,
                'allocated_seats' => $allocated,
                'discovered_installs' => $discovered,
                'effective_usage' => $effective,
                'compliance_status' => $complianceStatus,
                'true_up_deficit' => $trueUpDeficit,
                'estimated_true_up_cost_php' => $estimatedTrueUpCost,
                'unassigned_install_devices' => $unassignedInstallDevices,
            ];
        }

        $untrackedSoftware = [];
        foreach ($discoveredByApp as $appKey => $appData) {
            if (isset($matchedAppKeys[$appKey])) {
                continue;
            }

            $count = count($appData['device_ids']);
            if ($count >= 2) {
                $untrackedSoftware[] = [
                    'name' => $appData['display'],
                    'device_count' => $count,
                    'sample_asset_tags' => array_slice(array_column($appData['devices'], 'asset_tag'), 0, 5),
                ];
            }
        }

        usort($untrackedSoftware, fn (array $a, array $b): int => $b['device_count'] <=> $a['device_count']);

        return [
            'over_allocated_count' => $overAllocatedCount,
            'under_utilized_count' => $underUtilizedCount,
            'total_true_up_deficit' => $totalDeficit,
            'estimated_true_up_cost_php' => round($totalTrueUpCost, 2),
            'untracked_apps_count' => count($untrackedSoftware),
            'licenses' => $licenseResults,
            'untracked_software' => $untrackedSoftware,
        ];
    }

    private function softwareNamesMatch(string $normalizedLicense, string $normalizedApp): bool
    {
        if ($normalizedLicense === '' || $normalizedApp === '') {
            return false;
        }

        return $normalizedLicense === $normalizedApp
            || str_starts_with($normalizedLicense, $normalizedApp.' ')
            || str_starts_with($normalizedApp, $normalizedLicense.' ');
    }
}
