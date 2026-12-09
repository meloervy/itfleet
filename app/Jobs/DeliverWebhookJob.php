<?php

namespace App\Jobs;

use App\Models\WebhookSubscription;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class DeliverWebhookJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    /** @var array<int, int> */
    public array $backoff = [10, 60, 300];

    /**
     * @param  array<string, mixed>  $payload
     */
    public function __construct(
        public int $subscriptionId,
        public string $event,
        public array $payload,
    ) {}

    public function handle(): void
    {
        $subscription = WebhookSubscription::find($this->subscriptionId);
        if (! $subscription || ! $subscription->is_active) {
            return;
        }

        $deliveryId = (string) Str::uuid();
        $body = json_encode([
            'event' => $this->event,
            'delivery_id' => $deliveryId,
            'timestamp' => now()->toIso8601String(),
            'data' => $this->payload,
        ], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

        $signature = hash_hmac('sha256', $body, (string) $subscription->secret);

        try {
            $response = Http::timeout(10)
                ->withHeaders([
                    'X-ITFleet-Event' => $this->event,
                    'X-ITFleet-Signature' => 'sha256='.$signature,
                    'X-ITFleet-Delivery' => $deliveryId,
                ])
                ->withBody($body, 'application/json')
                ->post($subscription->url);

            $subscription->update([
                'last_triggered_at' => now(),
                'last_status_code' => $response->status(),
                'failure_count' => $response->successful() ? 0 : ($subscription->failure_count + 1),
            ]);

            if ($response->failed()) {
                throw new \RuntimeException("Webhook delivery failed with HTTP {$response->status()}.");
            }
        } catch (Throwable $e) {
            if (! $subscription->wasChanged('failure_count')) {
                $subscription->update([
                    'last_triggered_at' => now(),
                    'failure_count' => $subscription->failure_count + 1,
                ]);
            }

            throw $e;
        }
    }
}
