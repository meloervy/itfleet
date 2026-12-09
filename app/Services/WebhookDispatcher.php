<?php

namespace App\Services;

use App\Jobs\DeliverWebhookJob;
use App\Models\WebhookSubscription;

class WebhookDispatcher
{
    /**
     * Queue outbound signed webhook deliveries for all matching active subscriptions.
     *
     * @param  array<string, mixed>  $payload
     */
    public static function dispatch(string $event, array $payload): void
    {
        $subscriptions = WebhookSubscription::where('is_active', true)->get();

        foreach ($subscriptions as $subscription) {
            if ($subscription->subscribesTo($event)) {
                DeliverWebhookJob::dispatch($subscription->id, $event, $payload);
            }
        }
    }
}
