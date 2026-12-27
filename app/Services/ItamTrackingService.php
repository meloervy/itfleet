<?php

namespace App\Services;

use App\Models\Device;
use App\Models\MaintenanceLog;
use App\Models\SoftwareLicense;
use App\Services\Financial\DepreciationService;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;

class ItamTrackingService
{
    public const CACHE_KEYS = [
        'itfleet:nav_counts',
        'itfleet:itam:active_fleet_snapshot',
        'itfleet:itam:mismatches',
        'itfleet:itam:license_compliance',
        'itfleet:itam:financial_summary',
        'itfleet:itam:warranty_alerts',
        'itfleet:itam:maintenance_summary',
        'itfleet:itam:category_breakdown',
        'itfleet:itam:software_license_summary',
        'itfleet:itam:fleet_risk_score',
    ];

    private readonly DepreciationService $depreciationService;

    public function __construct(?DepreciationService $depreciationService = null)
    {
        $this->depreciationService = $depreciationService ?? new DepreciationService;
    }

    /**
     * Flush cached ITAM summary and navigation counter entries.
     */
    public static function flushCache(): void
    {
        foreach (self::CACHE_KEYS as $key) {
            Cache::forget($key);
        }
    }

    /**
     * Build and cache a single-pass active fleet snapshot powering financials,
     * warranty/EOL health, category counts, and operational risk scoring.
     *
     * @return array{
     *   financials: array<string, mixed>,
     *   warranties: array<string, mixed>,
     *   categories: array<string, int>,
     *   fleet_risk: array<string, mixed>
     * }
     */
    public function getActiveFleetSnapshot(): array
    {
        return Cache::remember('itfleet:itam:active_fleet_snapshot', 60, function (): array {
            $activeDevices = Device::query()
                ->where('status', '!=', 'retired')
                ->get([
                    'id',
                    'asset_tag',
                    'serial_number',
                    'brand',
                    'model',
                    'device_type',
                    'status',
                    'lifecycle_stage',
                    'condition',
                    'location',
                    'purchase_cost',
                    'purchase_date',
                    'year_acquired',
                    'depreciation_rate_percent',
                    'depreciation_method',
                    'useful_life_years',
                    'salvage_value',
                    'warranty_expiry',
                    'eol_date',
                ]);

            $stageCounts = Device::query()
                ->selectRaw('lifecycle_stage, COUNT(*) as total')
                ->groupBy('lifecycle_stage')
                ->pluck('total', 'lifecycle_stage');

            $warningDays = (int) config('itam.warranty_warning_days', 60);
            $now = Carbon::now();

            $totalAcquisitionCost = 0.0;
            $currentBookValue = 0.0;
            $categories = [
                'laptop' => 0,
                'desktop' => 0,
                'monitor' => 0,
                'mobile' => 0,
                'peripheral' => 0,
            ];
            $expiringSoon = [];
            $expired = [];
            $eolExpiringSoon = 0;
            $eolExpired = 0;
            $warrantyAtRisk = 0;
            $agingAtRisk = 0;
            $conditionAtRisk = 0;

            foreach ($activeDevices as $device) {
                $totalAcquisitionCost += $this->depreciationService->resolveAcquisitionCost($device);
                $currentBookValue += $this->depreciationService->calculateBookValue($device);

                if (array_key_exists($device->device_type, $categories)) {
                    $categories[$device->device_type]++;
                }

                if ($device->warranty_expiry !== null) {
                    $expiry = Carbon::parse($device->warranty_expiry)->endOfDay();
                    if ($expiry->isPast()) {
                        $expired[] = $device;
                        $warrantyAtRisk++;
                    } elseif ($now->diffInDays($expiry, false) <= $warningDays) {
                        $expiringSoon[] = $device;
                        $warrantyAtRisk++;
                    }
                } else {
                    $warrantyAtRisk++;
                }

                if ($device->eol_date !== null) {
                    $eolStatus = $device->eol_status;
                    if ($eolStatus === 'expired') {
                        $eolExpired++;
                    } elseif ($eolStatus === 'expiring_soon') {
                        $eolExpiringSoon++;
                    }
                }

                if ($device->isAging()) {
                    $agingAtRisk++;
                }

                if ($device->hasConditionRisk()) {
                    $conditionAtRisk++;
                }
            }

            $totalDepreciation = max(0, $totalAcquisitionCost - $currentBookValue);

            $stageBreakdown = [
                'acquisition' => (int) ($stageCounts['acquisition'] ?? 0),
                'deployment' => (int) ($stageCounts['deployment'] ?? 0),
                'reclaimed' => (int) ($stageCounts['reclaimed'] ?? 0),
                'maintenance' => (int) ($stageCounts['maintenance'] ?? 0),
                'retirement' => (int) ($stageCounts['retirement'] ?? 0),
            ];

            $totalActive = $activeDevices->count();

            if ($totalActive === 0) {
                $fleetRisk = [
                    'risk_score' => 0,
                    'risk_tier' => 'Low Risk',
                    'status_label' => 'Healthy Fleet',
                    'factors' => [
                        'warranty_risk_pct' => 0.0,
                        'aging_risk_pct' => 0.0,
                        'condition_risk_pct' => 0.0,
                    ],
                    'counts' => [
                        'total_active' => 0,
                        'warranty_at_risk' => 0,
                        'aging_at_risk' => 0,
                        'condition_at_risk' => 0,
                    ],
                    'key_alerts' => ['No active fleet hardware records.'],
                ];
            } else {
                $warrantyRiskPct = round(($warrantyAtRisk / $totalActive) * 100, 1);
                $agingRiskPct = round(($agingAtRisk / $totalActive) * 100, 1);
                $conditionRiskPct = round(($conditionAtRisk / $totalActive) * 100, 1);

                $compositeScore = (int) round(($warrantyRiskPct * 0.35) + ($agingRiskPct * 0.35) + ($conditionRiskPct * 0.30));
                $compositeScore = max(0, min(100, $compositeScore));

                $riskTier = match (true) {
                    $compositeScore <= 25 => 'Low Risk',
                    $compositeScore <= 55 => 'Moderate Risk',
                    default => 'Elevated Risk',
                };

                $statusLabel = match (true) {
                    $compositeScore <= 25 => 'Fleet Stable & Covered',
                    $compositeScore <= 55 => 'Attention Needed',
                    default => 'Urgent Lifecycle Refresh Required',
                };

                $alerts = [];
                if ($warrantyAtRisk > 0) {
                    $alerts[] = "{$warrantyAtRisk} devices (".round($warrantyRiskPct).'%) have expired or expiring warranties';
                }
                if ($agingAtRisk > 0) {
                    $alerts[] = "{$agingAtRisk} devices (".round($agingRiskPct).'%) are ≥ 3 years old in service';
                }
                if ($conditionAtRisk > 0) {
                    $alerts[] = "{$conditionAtRisk} devices (".round($conditionRiskPct).'%) require maintenance or have degraded condition';
                }
                if (empty($alerts)) {
                    $alerts[] = 'All active units are within warranty, modern, and in prime condition.';
                }

                $fleetRisk = [
                    'risk_score' => $compositeScore,
                    'risk_tier' => $riskTier,
                    'status_label' => $statusLabel,
                    'factors' => [
                        'warranty_risk_pct' => $warrantyRiskPct,
                        'aging_risk_pct' => $agingRiskPct,
                        'condition_risk_pct' => $conditionRiskPct,
                    ],
                    'counts' => [
                        'total_active' => $totalActive,
                        'warranty_at_risk' => $warrantyAtRisk,
                        'aging_at_risk' => $agingAtRisk,
                        'condition_at_risk' => $conditionAtRisk,
                    ],
                    'key_alerts' => $alerts,
                ];
            }

            return [
                'financials' => [
                    'total_acquisition_cost' => round($totalAcquisitionCost, 2),
                    'current_book_value' => round($currentBookValue, 2),
                    'total_depreciation' => round($totalDepreciation, 2),
                    'stage_breakdown' => $stageBreakdown,
                ],
                'warranties' => [
                    'expiring_soon_count' => count($expiringSoon),
                    'expired_count' => count($expired),
                    'expiring_soon_devices' => array_slice($expiringSoon, 0, 5),
                    'expired_devices' => array_slice($expired, 0, 5),
                    'eol_expiring_soon_count' => $eolExpiringSoon,
                    'eol_expired_count' => $eolExpired,
                ],
                'categories' => $categories,
                'fleet_risk' => $fleetRisk,
            ];
        });
    }

    /**
     * Calculate financial health, initial investment, and depreciated book value.
     */
    public function getFinancialSummary(): array
    {
        return $this->getActiveFleetSnapshot()['financials'];
    }

    /**
     * Get warranty health and approaching expirations.
     */
    public function getWarrantyAlerts(): array
    {
        return $this->getActiveFleetSnapshot()['warranties'];
    }

    /**
     * Maintenance activity summary and spend.
     */
    public function getMaintenanceSummary(): array
    {
        return Cache::remember('itfleet:itam:maintenance_summary', 60, function (): array {
            $totalSpend = MaintenanceLog::where('status', 'completed')->sum('cost');
            $activeCount = MaintenanceLog::whereIn('status', ['scheduled', 'in_progress'])->count();

            $recentLogs = MaintenanceLog::with('device')
                ->latest('started_at')
                ->take(5)
                ->get();

            return [
                'total_maintenance_spend' => round($totalSpend, 2),
                'active_maintenance_count' => $activeCount,
                'recent_logs' => $recentLogs,
            ];
        });
    }

    /**
     * Identify redundant or underutilized hardware assets to optimize efficiency.
     */
    public function detectRedundantAssets(): array
    {
        $idleHighSpec = Device::available()
            ->compute()
            ->whereIn('cpu_tier', ['high', 'workstation'])
            ->get();

        return [
            'idle_high_spec_count' => $idleHighSpec->count(),
            'idle_high_spec_devices' => $idleHighSpec,
        ];
    }

    /**
     * Return asset inventory counts grouped by hardware category.
     *
     * @return array<string, int>
     */
    public function getCategoryBreakdown(): array
    {
        return $this->getActiveFleetSnapshot()['categories'];
    }

    /**
     * Summarize software license seat utilization, annualized spend, and renewals.
     *
     * @return array<string, int|float>
     */
    public function getSoftwareLicenseSummary(): array
    {
        return Cache::remember('itfleet:itam:software_license_summary', 60, function (): array {
            $licenses = SoftwareLicense::withCount('activeAssignments')->get();

            $totalLicenses = $licenses->count();
            $activeLicenses = $licenses->where('status', 'active');
            $totalSeats = (int) $activeLicenses->sum('total_seats');
            $assignedSeats = (int) $activeLicenses->sum('active_assignments_count');
            $availableSeats = max(0, $totalSeats - $assignedSeats);
            $utilizationPct = $totalSeats > 0 ? round(($assignedSeats / $totalSeats) * 100, 1) : 0.0;
            $annualSpend = round((float) $activeLicenses->sum(fn (SoftwareLicense $l) => $l->annualized_cost), 2);
            $expiringSoonCount = $activeLicenses->filter(fn (SoftwareLicense $l) => $l->renewal_status === 'expiring_soon')->count();
            $expiredCount = $activeLicenses->filter(fn (SoftwareLicense $l) => $l->renewal_status === 'expired')->count();

            return [
                'total_licenses' => $totalLicenses,
                'active_licenses' => $activeLicenses->count(),
                'total_seats' => $totalSeats,
                'assigned_seats' => $assignedSeats,
                'available_seats' => $availableSeats,
                'seat_utilization_pct' => $utilizationPct,
                'annual_software_spend' => $annualSpend,
                'expiring_soon_count' => $expiringSoonCount,
                'expired_count' => $expiredCount,
            ];
        });
    }

    /**
     * Calculate composite Fleet Operational Risk Score (0 - 100).
     * Combining warranty vulnerability, asset aging, and physical/maintenance health.
     *
     * @return array{
     *   risk_score: int,
     *   risk_tier: string,
     *   status_label: string,
     *   factors: array{
     *     warranty_risk_pct: float,
     *     aging_risk_pct: float,
     *     condition_risk_pct: float
     *   },
     *   counts: array{
     *     total_active: int,
     *     warranty_at_risk: int,
     *     aging_at_risk: int,
     *     condition_at_risk: int
     *   },
     *   key_alerts: array<string>
     * }
     */
    public function getFleetRiskScore(): array
    {
        return $this->getActiveFleetSnapshot()['fleet_risk'];
    }
}
