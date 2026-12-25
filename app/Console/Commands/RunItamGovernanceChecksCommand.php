<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\Assignment;
use App\Models\Contract;
use App\Models\Device;
use App\Models\SoftwareLicense;
use App\Models\User;
use App\Notifications\ItamAlertNotification;
use App\Services\AuditLogService;
use App\Services\Sam\LicenseComplianceService;
use App\Services\WebhookDispatcher;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification;

class RunItamGovernanceChecksCommand extends Command
{
    protected $signature = 'itam:run-governance-checks {--stale-days=45 : Days without discovery check-in before flagging ghost asset}';

    protected $description = 'Detect ghost/stale assets, expiring/expired contracts, warranties, EOL risks, license renewals, SAM deficits, and overdue loaner returns.';

    public function handle(LicenseComplianceService $complianceService): int
    {
        $staleDays = max(1, (int) $this->option('stale-days'));
        $warningDays = (int) config('itam.warranty_warning_days', 60);
        $today = now()->toDateString();
        $warningCutoff = now()->addDays($warningDays)->toDateString();

        $recipients = User::query()
            ->where('is_active', true)
            ->whereIn('role', [UserRole::Admin->value, UserRole::Manager->value])
            ->get();

        // 1. Ghost / Stale Asset Detection
        $staleCutoff = now()->subDays($staleDays);
        $ghostDevices = Device::query()
            ->where('status', 'assigned')
            ->where('is_stale', false)
            ->whereNotNull('last_seen_at')
            ->where('last_seen_at', '<', $staleCutoff)
            ->get();

        foreach ($ghostDevices as $device) {
            $device->update([
                'is_stale' => true,
                'flagged_stale_at' => now(),
            ]);

            AuditLogService::record(
                category: 'discovery',
                action: 'discovery.ghost_flagged',
                summary: "Flagged {$device->asset_tag} as ghost/stale (last seen > {$staleDays} days ago)",
                subject: $device,
                subjectLabel: $device->asset_tag,
                metadata: ['last_seen_at' => $device->last_seen_at?->toIso8601String()],
            );

            $dedupeKey = "ghost:{$device->id}:{$today}";
            $this->notifyOnce($recipients, 'discovery.ghost_asset', $dedupeKey, new ItamAlertNotification(
                alertType: 'discovery.ghost_asset',
                severity: 'warning',
                title: "Ghost Asset Detected: {$device->asset_tag}",
                message: "{$device->asset_tag} ({$device->brand} {$device->model}) has not checked in for over {$staleDays} days.",
                actionUrl: "/devices/{$device->id}",
                metadata: ['device_id' => $device->id, 'dedupe_key' => $dedupeKey],
            ));
        }

        // 2. Contract Auto-Expiration & Opt-Out Notice Alerts
        $expiredContracts = Contract::query()
            ->whereIn('status', ['active', 'expiring_soon'])
            ->whereNotNull('end_date')
            ->whereDate('end_date', '<', $today)
            ->get();

        foreach ($expiredContracts as $contract) {
            $contract->update(['status' => 'expired']);

            AuditLogService::record(
                category: 'contract',
                action: 'contract.expired',
                summary: "Contract {$contract->contract_number} ({$contract->title}) automatically marked expired",
                subject: $contract,
                subjectLabel: $contract->contract_number,
                metadata: ['end_date' => $contract->end_date?->toDateString()],
            );

            $contractRecipients = $this->withOwner($recipients, $contract->owner);
            $dedupeKey = "contract-expired:{$contract->id}:{$today}";
            $this->notifyOnce($contractRecipients, 'contract.expired', $dedupeKey, new ItamAlertNotification(
                alertType: 'contract.expired',
                severity: 'danger',
                title: "Contract Expired: {$contract->contract_number}",
                message: "{$contract->title} expired on {$contract->end_date?->toDateString()}.",
                actionUrl: '/contracts',
                metadata: ['contract_id' => $contract->id, 'dedupe_key' => $dedupeKey],
            ));
        }

        $expiringContracts = Contract::query()
            ->where('status', 'active')
            ->whereNotNull('end_date')
            ->get()
            ->filter(fn (Contract $contract): bool => $contract->is_within_notice_window);

        foreach ($expiringContracts as $contract) {
            $contract->update(['status' => 'expiring_soon']);

            $contractRecipients = $this->withOwner($recipients, $contract->owner);
            $dedupeKey = "contract-expiring:{$contract->id}:{$today}";
            $this->notifyOnce($contractRecipients, 'contract.expiring', $dedupeKey, new ItamAlertNotification(
                alertType: 'contract.expiring',
                severity: 'warning',
                title: "Contract Renewal Notice: {$contract->contract_number}",
                message: "{$contract->title} has entered its {$contract->notice_days}-day opt-out notice window (ends {$contract->end_date?->toDateString()}).",
                actionUrl: '/contracts',
                metadata: ['contract_id' => $contract->id, 'dedupe_key' => $dedupeKey],
            ));

            WebhookDispatcher::dispatch('contract.expiring', [
                'contract_id' => $contract->id,
                'contract_number' => $contract->contract_number,
                'title' => $contract->title,
                'end_date' => $contract->end_date?->toDateString(),
                'notice_days' => $contract->notice_days,
            ]);
        }

        // 3. Hardware Warranty Expiration Alerts
        $warrantyRiskDevices = Device::query()
            ->where('status', '!=', 'retired')
            ->whereNotNull('warranty_expiry')
            ->whereDate('warranty_expiry', '<=', $warningCutoff)
            ->get(['id', 'asset_tag', 'warranty_expiry']);

        if ($warrantyRiskDevices->isNotEmpty()) {
            $expiredWarrantyCount = $warrantyRiskDevices
                ->filter(fn (Device $d): bool => $d->warranty_expiry !== null && $d->warranty_expiry->toDateString() < $today)
                ->count();
            $expiringWarrantyCount = $warrantyRiskDevices->count() - $expiredWarrantyCount;
            $dedupeKey = "warranty:{$today}:{$warrantyRiskDevices->count()}:{$expiredWarrantyCount}";

            $this->notifyOnce($recipients, 'asset.warranty_expiring', $dedupeKey, new ItamAlertNotification(
                alertType: 'asset.warranty_expiring',
                severity: $expiredWarrantyCount > 0 ? 'danger' : 'warning',
                title: "Warranty Attention Required ({$warrantyRiskDevices->count()})",
                message: "{$expiredWarrantyCount} active device(s) have expired warranties and {$expiringWarrantyCount} expire within {$warningDays} days.",
                actionUrl: '/devices?warranty=expiring_soon',
                metadata: [
                    'expired_count' => $expiredWarrantyCount,
                    'expiring_soon_count' => $expiringWarrantyCount,
                    'asset_tags' => $warrantyRiskDevices->pluck('asset_tag')->take(10)->values()->all(),
                    'dedupe_key' => $dedupeKey,
                ],
            ));

            WebhookDispatcher::dispatch('asset.warranty_expiring', [
                'total_at_risk' => $warrantyRiskDevices->count(),
                'expired_count' => $expiredWarrantyCount,
                'expiring_soon_count' => $expiringWarrantyCount,
            ]);
        }

        // 4. Hardware End-of-Life (EOL) Alerts
        $eolCutoff = now()->addDays(90)->toDateString();
        $eolDevices = Device::query()
            ->where('status', '!=', 'retired')
            ->whereNotNull('eol_date')
            ->whereDate('eol_date', '<=', $eolCutoff)
            ->get(['id', 'asset_tag', 'eol_date']);

        if ($eolDevices->isNotEmpty()) {
            $dedupeKey = "eol:{$today}:{$eolDevices->count()}";
            $this->notifyOnce($recipients, 'asset.eol_risk', $dedupeKey, new ItamAlertNotification(
                alertType: 'asset.eol_risk',
                severity: 'warning',
                title: "Hardware EOL Risk ({$eolDevices->count()})",
                message: "{$eolDevices->count()} active device(s) have reached or are within 90 days of End-of-Life.",
                actionUrl: '/devices',
                metadata: [
                    'eol_count' => $eolDevices->count(),
                    'asset_tags' => $eolDevices->pluck('asset_tag')->take(10)->values()->all(),
                    'dedupe_key' => $dedupeKey,
                ],
            ));
        }

        // 5. Software License Renewal & SAM Over-Allocation Alerts
        $renewalLicenses = SoftwareLicense::query()
            ->where('status', 'active')
            ->whereNotNull('renewal_date')
            ->whereDate('renewal_date', '<=', $warningCutoff)
            ->get(['id', 'name', 'renewal_date']);

        if ($renewalLicenses->isNotEmpty()) {
            $dedupeKey = "license-renewal:{$today}:{$renewalLicenses->count()}";
            $this->notifyOnce($recipients, 'license.renewal_alert', $dedupeKey, new ItamAlertNotification(
                alertType: 'license.renewal_alert',
                severity: 'warning',
                title: "Software Renewals Due ({$renewalLicenses->count()})",
                message: "{$renewalLicenses->count()} active software license(s) are expired or renewing within {$warningDays} days.",
                actionUrl: '/licenses?renewal_filter=needs_attention',
                metadata: [
                    'license_count' => $renewalLicenses->count(),
                    'licenses' => $renewalLicenses->pluck('name')->take(10)->values()->all(),
                    'dedupe_key' => $dedupeKey,
                ],
            ));

            WebhookDispatcher::dispatch('license.renewal_alert', [
                'license_count' => $renewalLicenses->count(),
                'licenses' => $renewalLicenses->pluck('name')->take(10)->values()->all(),
            ]);
        }

        $compliance = $complianceService->evaluateFleetCompliance();
        if ($compliance['over_allocated_count'] > 0) {
            $dedupeKey = "sam-over-allocated:{$today}:{$compliance['over_allocated_count']}:{$compliance['total_true_up_deficit']}";
            $this->notifyOnce($recipients, 'license.over_allocated', $dedupeKey, new ItamAlertNotification(
                alertType: 'license.over_allocated',
                severity: 'danger',
                title: "SAM Compliance Deficit ({$compliance['over_allocated_count']} License(s))",
                message: "{$compliance['over_allocated_count']} software license(s) exceed entitled seats by {$compliance['total_true_up_deficit']} total seat(s) (true-up required).",
                actionUrl: '/licenses',
                metadata: [
                    'over_allocated_count' => $compliance['over_allocated_count'],
                    'total_true_up_deficit' => $compliance['total_true_up_deficit'],
                    'dedupe_key' => $dedupeKey,
                ],
            ));
        }

        // 6. Overdue Loaner Returns
        $overdueLoaners = Assignment::query()
            ->with(['device:id,asset_tag', 'employee:id,name'])
            ->whereNull('unassigned_at')
            ->whereNotNull('expected_return_at')
            ->whereDate('expected_return_at', '<', $today)
            ->get();

        if ($overdueLoaners->isNotEmpty()) {
            $dedupeKey = "overdue-loaners:{$today}:{$overdueLoaners->count()}";
            $this->notifyOnce($recipients, 'custody.overdue_loaners', $dedupeKey, new ItamAlertNotification(
                alertType: 'custody.overdue_loaners',
                severity: 'danger',
                title: "Overdue Loaner Returns ({$overdueLoaners->count()})",
                message: "{$overdueLoaners->count()} loaner device(s) have passed their expected return date.",
                actionUrl: '/custody?filter=overdue',
                metadata: [
                    'overdue_count' => $overdueLoaners->count(),
                    'asset_tags' => $overdueLoaners->pluck('device.asset_tag')->filter()->values()->all(),
                    'dedupe_key' => $dedupeKey,
                ],
            ));
        }

        $this->info(sprintf(
            'Governance checks complete: %d ghost assets flagged, %d contracts expired, %d expiring_soon, %d warranty risks, %d EOL risks, %d license renewals, %d SAM deficits, %d overdue loaners.',
            $ghostDevices->count(),
            $expiredContracts->count(),
            $expiringContracts->count(),
            $warrantyRiskDevices->count(),
            $eolDevices->count(),
            $renewalLicenses->count(),
            $compliance['over_allocated_count'],
            $overdueLoaners->count()
        ));

        return self::SUCCESS;
    }

    /**
     * Send an alert notification only to recipients who have not received an unread copy for the same dedupe key in the last 24 hours.
     *
     * @param  Collection<int, User>  $recipients
     */
    private function notifyOnce(
        Collection $recipients,
        string $alertType,
        string $dedupeKey,
        ItamAlertNotification $notification
    ): void {
        if ($recipients->isEmpty()) {
            return;
        }

        $cutoff = now()->subHours(24);
        $targets = $recipients->filter(function (User $user) use ($alertType, $dedupeKey, $cutoff): bool {
            return ! $user->unreadNotifications()
                ->where('created_at', '>=', $cutoff)
                ->get(['data'])
                ->contains(static function ($row) use ($alertType, $dedupeKey): bool {
                    $data = is_array($row->data) ? $row->data : [];

                    return ($data['type'] ?? null) === $alertType
                        && ($data['metadata']['dedupe_key'] ?? null) === $dedupeKey;
                });
        });

        if ($targets->isNotEmpty()) {
            Notification::send($targets, $notification);
        }
    }

    /**
     * @param  Collection<int, User>  $recipients
     * @return Collection<int, User>
     */
    private function withOwner(Collection $recipients, ?User $owner): Collection
    {
        if (! $owner || $recipients->contains('id', $owner->id)) {
            return $recipients;
        }

        return $recipients->concat([$owner]);
    }
}
