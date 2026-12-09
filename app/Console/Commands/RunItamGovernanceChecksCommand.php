<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\Assignment;
use App\Models\Contract;
use App\Models\Device;
use App\Models\User;
use App\Notifications\ItamAlertNotification;
use App\Services\AuditLogService;
use App\Services\WebhookDispatcher;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Notification;

class RunItamGovernanceChecksCommand extends Command
{
    protected $signature = 'itam:run-governance-checks {--stale-days=45 : Days without discovery check-in before flagging ghost asset}';

    protected $description = 'Detect ghost/stale assets, expiring contracts within notice window, and overdue loaner returns.';

    public function handle(): int
    {
        $staleDays = max(1, (int) $this->option('stale-days'));
        $recipients = User::query()
            ->where('is_active', true)
            ->whereIn('role', [UserRole::Admin->value, UserRole::Manager->value])
            ->get();

        // 1. Ghost / Stale Asset Detection (FR-DISC-005)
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

            if ($recipients->isNotEmpty()) {
                Notification::send($recipients, new ItamAlertNotification(
                    alertType: 'discovery.ghost_asset',
                    severity: 'warning',
                    title: "Ghost Asset Detected: {$device->asset_tag}",
                    message: "{$device->asset_tag} ({$device->brand} {$device->model}) has not checked in for over {$staleDays} days.",
                    actionUrl: "/devices/{$device->id}",
                    metadata: ['device_id' => $device->id],
                ));
            }
        }

        // 2. Contract Opt-Out Notice Alerts (FR-PROC-003)
        $expiringContracts = Contract::query()
            ->where('status', 'active')
            ->whereNotNull('end_date')
            ->get()
            ->filter(fn (Contract $contract): bool => $contract->is_within_notice_window);

        foreach ($expiringContracts as $contract) {
            $contract->update(['status' => 'expiring_soon']);

            $contractRecipients = $recipients;
            if ($contract->owner && ! $recipients->contains('id', $contract->owner->id)) {
                $contractRecipients = $recipients->push($contract->owner);
            }

            if ($contractRecipients->isNotEmpty()) {
                Notification::send($contractRecipients, new ItamAlertNotification(
                    alertType: 'contract.expiring',
                    severity: 'warning',
                    title: "Contract Renewal Notice: {$contract->contract_number}",
                    message: "{$contract->title} has entered its {$contract->notice_days}-day opt-out notice window (ends {$contract->end_date?->toDateString()}).",
                    actionUrl: '/contracts',
                    metadata: ['contract_id' => $contract->id],
                ));
            }

            WebhookDispatcher::dispatch('contract.expiring', [
                'contract_id' => $contract->id,
                'contract_number' => $contract->contract_number,
                'title' => $contract->title,
                'end_date' => $contract->end_date?->toDateString(),
                'notice_days' => $contract->notice_days,
            ]);
        }

        // 3. Overdue Loaner Returns (FR-HAM-005)
        $overdueLoaners = Assignment::query()
            ->with(['device:id,asset_tag', 'employee:id,name'])
            ->whereNull('unassigned_at')
            ->whereNotNull('expected_return_at')
            ->whereDate('expected_return_at', '<', now()->toDateString())
            ->get();

        if ($overdueLoaners->isNotEmpty() && $recipients->isNotEmpty()) {
            Notification::send($recipients, new ItamAlertNotification(
                alertType: 'custody.overdue_loaners',
                severity: 'danger',
                title: "Overdue Loaner Returns ({$overdueLoaners->count()})",
                message: "{$overdueLoaners->count()} loaner device(s) have passed their expected return date.",
                actionUrl: '/custody?filter=overdue',
                metadata: [
                    'overdue_count' => $overdueLoaners->count(),
                    'asset_tags' => $overdueLoaners->pluck('device.asset_tag')->filter()->values()->all(),
                ],
            ));
        }

        $this->info(sprintf(
            'Governance checks complete: %d ghost assets flagged, %d contracts marked expiring_soon, %d overdue loaners.',
            $ghostDevices->count(),
            $expiringContracts->count(),
            $overdueLoaners->count()
        ));

        return self::SUCCESS;
    }
}
