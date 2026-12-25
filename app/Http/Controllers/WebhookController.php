<?php

namespace App\Http\Controllers;

use App\Jobs\DeliverWebhookJob;
use App\Models\WebhookSubscription;
use App\Services\AuditLogService;
use App\Services\Security\WebhookUrlValidator;
use Closure;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use InvalidArgumentException;

class WebhookController extends Controller
{
    public function index(): Response
    {
        $subscriptions = WebhookSubscription::query()
            ->with('creator:id,name')
            ->orderByDesc('created_at')
            ->get();

        return Inertia::render('Admin/Webhooks/Index', [
            'webhooks' => $subscriptions,
            'supported_events' => WebhookSubscription::SUPPORTED_EVENTS,
        ]);
    }

    public function store(Request $request, WebhookUrlValidator $urlValidator): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'url' => [
                'required',
                'url',
                'max:500',
                function (string $attribute, mixed $value, Closure $fail) use ($urlValidator): void {
                    try {
                        $urlValidator->assertSafe((string) $value);
                    } catch (InvalidArgumentException $e) {
                        $fail($e->getMessage());
                    }
                },
            ],
            'secret' => ['nullable', 'string', 'min:16', 'max:255'],
            'events' => ['required', 'array', 'min:1'],
            'events.*' => ['string', Rule::in(WebhookSubscription::SUPPORTED_EVENTS)],
            'is_active' => ['boolean'],
        ]);

        $secret = ! empty($validated['secret']) ? $validated['secret'] : Str::random(40);

        $webhook = WebhookSubscription::create([
            'name' => $validated['name'],
            'url' => $validated['url'],
            'secret' => $secret,
            'events' => array_values(array_unique($validated['events'])),
            'is_active' => $validated['is_active'] ?? true,
            'created_by_user_id' => $request->user()?->id,
        ]);

        AuditLogService::record(
            category: 'system',
            action: 'webhook.created',
            summary: "Registered webhook subscription '{$webhook->name}'",
            subject: $webhook,
            subjectLabel: $webhook->name,
            metadata: ['events' => $webhook->events],
            request: $request,
        );

        return redirect()
            ->back()
            ->with('success', "Webhook '{$webhook->name}' registered.")
            ->with('webhook_secret', $secret);
    }

    public function update(Request $request, WebhookSubscription $webhook, WebhookUrlValidator $urlValidator): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'url' => [
                'required',
                'url',
                'max:500',
                function (string $attribute, mixed $value, Closure $fail) use ($urlValidator): void {
                    try {
                        $urlValidator->assertSafe((string) $value);
                    } catch (InvalidArgumentException $e) {
                        $fail($e->getMessage());
                    }
                },
            ],
            'events' => ['required', 'array', 'min:1'],
            'events.*' => ['string', Rule::in(WebhookSubscription::SUPPORTED_EVENTS)],
            'is_active' => ['boolean'],
        ]);

        $webhook->update([
            'name' => $validated['name'],
            'url' => $validated['url'],
            'events' => array_values(array_unique($validated['events'])),
            'is_active' => $validated['is_active'] ?? $webhook->is_active,
        ]);

        return redirect()->back()->with('success', "Webhook '{$webhook->name}' updated.");
    }

    public function destroy(Request $request, WebhookSubscription $webhook): RedirectResponse
    {
        $name = $webhook->name;
        $webhook->delete();

        AuditLogService::record(
            category: 'system',
            action: 'webhook.deleted',
            summary: "Removed webhook subscription '{$name}'",
            subjectLabel: $name,
            request: $request,
        );

        return redirect()->back()->with('success', "Webhook '{$name}' removed.");
    }

    public function test(WebhookSubscription $webhook): RedirectResponse
    {
        DeliverWebhookJob::dispatch($webhook->id, 'asset.state_changed', [
            'test' => true,
            'subscription_id' => $webhook->id,
            'message' => 'ITFleet webhook connectivity test payload.',
        ]);

        return redirect()->back()->with('success', "Queued test delivery for '{$webhook->name}'.");
    }
}
