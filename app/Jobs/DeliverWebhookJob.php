<?php

namespace App\Jobs;

use App\Models\WebhookSubscription;
use App\Services\AuditLogService;
use App\Services\Security\WebhookUrlValidator;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

class DeliverWebhookJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public int $timeout = 30;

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

    public function handle(?WebhookUrlValidator $urlValidator = null): void
    {
        $urlValidator ??= app(WebhookUrlValidator::class);

        $subscription = WebhookSubscription::find($this->subscriptionId);
        if (! $subscription || ! $subscription->is_active) {
            return;
        }

        try {
            $urlValidator->assertSafe($subscription->url);
        } catch (InvalidArgumentException $e) {
            $subscription->update([
                'last_triggered_at' => now(),
                'failure_count' => $subscription->failure_count + 1,
            ]);

            $this->fail($e);

            return;
        }

        if (config('itam.demo_mode') && ! config('itam.allow_live_webhooks_in_demo')) {
            $subscription->update([
                'last_triggered_at' => now(),
                'last_status_code' => 200,
                'failure_count' => 0,
            ]);

            AuditLogService::record(
                category: 'system',
                action: 'webhook.demo_simulated',
                summary: "Simulated webhook delivery for '{$subscription->name}' ({$this->event}) in demo mode",
                subject: $subscription,
                subjectLabel: $subscription->name,
                metadata: [
                    'event' => $this->event,
                    'url' => $subscription->url,
                    'simulated' => true,
                ],
            );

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
                ->withoutRedirecting()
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

    public function failed(?Throwable $exception): void
    {
        Log::error('Webhook delivery permanently failed', [
            'subscription_id' => $this->subscriptionId,
            'event' => $this->event,
            'error' => $exception?->getMessage(),
        ]);
    }
}
