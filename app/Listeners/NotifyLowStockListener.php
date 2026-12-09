<?php

namespace App\Listeners;

use App\Enums\UserRole;
use App\Events\LowStockDetected;
use App\Models\User;
use App\Notifications\ItamAlertNotification;
use App\Services\WebhookDispatcher;
use Illuminate\Support\Facades\Notification;

class NotifyLowStockListener
{
    public function handle(LowStockDetected $event): void
    {
        $recipients = User::query()
            ->where('is_active', true)
            ->whereIn('role', [UserRole::Admin->value, UserRole::Manager->value])
            ->get();

        if ($recipients->isNotEmpty()) {
            Notification::send($recipients, new ItamAlertNotification(
                alertType: 'stockroom.low_stock',
                severity: 'warning',
                title: "Low Stock Alert: {$event->stockroom->name}",
                message: "{$event->stockroom->name} ({$event->stockroom->code}) dropped to {$event->availableCount} available units (min threshold: {$event->minThreshold}).",
                actionUrl: '/stockrooms',
                metadata: [
                    'stockroom_id' => $event->stockroom->id,
                    'stockroom_code' => $event->stockroom->code,
                    'available_count' => $event->availableCount,
                    'min_threshold' => $event->minThreshold,
                ],
            ));
        }

        WebhookDispatcher::dispatch('stockroom.low_stock', [
            'stockroom_id' => $event->stockroom->id,
            'code' => $event->stockroom->code,
            'name' => $event->stockroom->name,
            'available_count' => $event->availableCount,
            'min_threshold' => $event->minThreshold,
        ]);
    }
}
