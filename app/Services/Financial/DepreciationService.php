<?php

namespace App\Services\Financial;

use App\Models\Device;
use App\Models\Employee;
use Carbon\Carbon;

class DepreciationService
{
    public const METHODS = ['straight_line', 'double_declining', 'sum_of_years_digits'];

    /**
     * Resolve effective acquisition cost for a device, falling back to category defaults.
     */
    public function resolveAcquisitionCost(Device $device): float
    {
        if ($device->purchase_cost !== null) {
            return (float) $device->purchase_cost;
        }

        return match ($device->device_type) {
            'monitor' => 18000.00,
            'mobile' => 38000.00,
            'peripheral' => 8500.00,
            default => (float) config('itam.default_purchase_cost', 65000.00),
        };
    }

    /**
     * Compute depreciated book value using the configured depreciation method.
     */
    public function calculateBookValue(Device $device): float
    {
        $cost = $this->resolveAcquisitionCost($device);
        $salvageFloor = $device->salvage_value !== null
            ? max(0.0, (float) $device->salvage_value)
            : ($cost * 0.10);

        $now = Carbon::now();
        $startDate = $device->purchase_date
            ? Carbon::parse($device->purchase_date)
            : Carbon::createFromDate($device->year_acquired ?: $now->year, 1, 1);

        $yearsElapsed = $startDate->isFuture()
            ? 0.0
            : max(0.0, $startDate->diffInDays($now, false) / 365.25);

        $method = $device->depreciation_method ?: 'straight_line';

        if ($method === 'double_declining') {
            $usefulLife = max(1, (int) ($device->useful_life_years ?: 5));
            $ddbRate = min(1.0, 2.0 / $usefulLife);
            $depreciated = $cost * pow(1.0 - $ddbRate, min($yearsElapsed, (float) $usefulLife));

            return round(max($salvageFloor, $depreciated), 2);
        }

        if ($method === 'sum_of_years_digits') {
            $usefulLife = max(1, (int) ($device->useful_life_years ?: 5));
            $depreciableBase = max(0.0, $cost - $salvageFloor);
            $sydDenominator = ($usefulLife * ($usefulLife + 1)) / 2;

            $t = min($yearsElapsed, (float) $usefulLife);
            $fullYears = (int) floor($t);
            $fraction = $t - $fullYears;

            $accumulated = 0.0;
            for ($year = 1; $year <= $fullYears; $year++) {
                $remainingLife = $usefulLife - $year + 1;
                $accumulated += $depreciableBase * ($remainingLife / $sydDenominator);
            }

            if ($fraction > 0 && $fullYears < $usefulLife) {
                $nextRemainingLife = $usefulLife - $fullYears;
                $accumulated += $depreciableBase * ($nextRemainingLife / $sydDenominator) * $fraction;
            }

            return round(max($salvageFloor, $cost - $accumulated), 2);
        }

        // Straight-Line: honor explicit salvage_value or explicit non-default useful_life_years
        if ($device->salvage_value !== null) {
            $usefulLife = max(1, (int) ($device->useful_life_years ?: 5));
            $depreciableBase = max(0.0, $cost - $salvageFloor);
            $depreciated = $cost - ($depreciableBase * (min($yearsElapsed, (float) $usefulLife) / $usefulLife));

            return round(max($salvageFloor, $depreciated), 2);
        }

        if ($device->useful_life_years !== null
            && (int) $device->useful_life_years !== 5
            && ($device->depreciation_rate_percent === null || (float) $device->depreciation_rate_percent === 20.0)
        ) {
            $rate = 1.0 / max(1, (int) $device->useful_life_years);
        } else {
            $rate = ($device->depreciation_rate_percent ?? 20.00) / 100.0;
        }

        $depreciated = $cost * (1 - ($rate * $yearsElapsed));

        return round(max($salvageFloor, $depreciated), 2);
    }

    /**
     * Calculate Total Cost of Ownership (TCO) for an individual hardware asset.
     *
     * @return array{
     *   acquisition_cost: float,
     *   maintenance_cost: float,
     *   book_value: float,
     *   accumulated_depreciation: float,
     *   total_tco: float,
     *   depreciation_method: string
     * }
     */
    public function calculateAssetTco(Device $device): array
    {
        $acquisitionCost = round($this->resolveAcquisitionCost($device), 2);
        $bookValue = $this->calculateBookValue($device);
        $accumulatedDepreciation = round(max(0.0, $acquisitionCost - $bookValue), 2);
        $maintenanceCost = round((float) $device->maintenanceLogs()->where('status', 'completed')->sum('cost'), 2);
        $totalTco = round($acquisitionCost + $maintenanceCost, 2);

        return [
            'acquisition_cost' => $acquisitionCost,
            'maintenance_cost' => $maintenanceCost,
            'book_value' => $bookValue,
            'accumulated_depreciation' => $accumulatedDepreciation,
            'total_tco' => $totalTco,
            'depreciation_method' => $device->depreciation_method ?: 'straight_line',
        ];
    }

    /**
     * Calculate Total Cost of Ownership (TCO) allocated to an employee across active hardware and licenses.
     *
     * @return array{
     *   hardware_acquisition_cost: float,
     *   hardware_maintenance_cost: float,
     *   annual_software_cost: float,
     *   total_tco: float
     * }
     */
    public function calculateEmployeeTco(Employee $employee): array
    {
        $employee->loadMissing(['activeAssignments.device', 'activeLicenseAssignments.license']);

        $hardwareAcquisition = 0.0;
        $hardwareMaintenance = 0.0;

        foreach ($employee->activeAssignments as $assignment) {
            if ($assignment->device) {
                $tco = $this->calculateAssetTco($assignment->device);
                $hardwareAcquisition += $tco['acquisition_cost'];
                $hardwareMaintenance += $tco['maintenance_cost'];
            }
        }

        $annualSoftware = 0.0;
        foreach ($employee->activeLicenseAssignments as $licenseAssignment) {
            $license = $licenseAssignment->license;
            if ($license) {
                $seatAnnual = $license->billing_cycle === 'monthly'
                    ? ($license->cost_per_seat * 12)
                    : $license->cost_per_seat;
                $annualSoftware += (float) $seatAnnual;
            }
        }

        return [
            'hardware_acquisition_cost' => round($hardwareAcquisition, 2),
            'hardware_maintenance_cost' => round($hardwareMaintenance, 2),
            'annual_software_cost' => round($annualSoftware, 2),
            'total_tco' => round($hardwareAcquisition + $hardwareMaintenance + $annualSoftware, 2),
        ];
    }

    /**
     * Generate ERP depreciation journal rows for all non-retired hardware assets.
     *
     * @return array<int, array<string, mixed>>
     */
    public function generateDepreciationJournalRows(): array
    {
        $devices = Device::where('status', '!=', 'retired')
            ->orderBy('asset_tag')
            ->get();

        return $devices->map(function (Device $device): array {
            $acquisition = round($this->resolveAcquisitionCost($device), 2);
            $bookValue = $this->calculateBookValue($device);
            $accumulated = round(max(0.0, $acquisition - $bookValue), 2);

            return [
                'asset_tag' => $device->asset_tag,
                'asset_uuid' => $device->asset_uuid,
                'brand' => $device->brand,
                'model' => $device->model,
                'method' => $device->depreciation_method ?: 'straight_line',
                'useful_life_years' => (int) ($device->useful_life_years ?: 5),
                'acquisition_cost' => $acquisition,
                'accumulated_depreciation' => $accumulated,
                'net_book_value' => $bookValue,
                'purchase_date' => $device->purchase_date?->toDateString() ?? '',
                'vendor' => $device->vendor ?? '',
            ];
        })->all();
    }
}
