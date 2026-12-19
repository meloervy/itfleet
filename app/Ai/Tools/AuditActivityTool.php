<?php

namespace App\Ai\Tools;

use App\Models\AuditLog;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

class AuditActivityTool implements Tool
{
    public function name(): string
    {
        return 'inspect_audit_activity';
    }

    /**
     * Get the description of the tool's purpose.
     */
    public function description(): Stringable|string
    {
        return 'Inspect the immutable enterprise ITAM audit log trail across asset changes, custody checkouts/checkins, procurement, contracts, licenses, stockrooms, and RBAC events.';
    }

    /**
     * Execute the read-only audit log query.
     */
    public function handle(Request $request): Stringable|string
    {
        $limit = max(1, min(25, (int) ($request['limit'] ?? 15)));
        $days = max(1, min(90, (int) ($request['days'] ?? 14)));
        $category = strtolower(trim((string) ($request['category'] ?? '')));
        $search = trim((string) ($request['query'] ?? ''));

        $baseQuery = AuditLog::query()
            ->where('created_at', '>=', now()->subDays($days))
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($category !== '') {
            $baseQuery->where('category', $category);
        }

        if ($search !== '') {
            $baseQuery->where(function ($q) use ($search): void {
                $q->where('summary', 'like', "%{$search}%")
                    ->orWhere('actor_name', 'like', "%{$search}%")
                    ->orWhere('subject_label', 'like', "%{$search}%")
                    ->orWhere('action', 'like', "%{$search}%");
            });
        }

        $totalMatched = (clone $baseQuery)->count();
        $logs = (clone $baseQuery)->limit($limit)->get();

        $events = [];
        $cards = [];

        foreach ($logs as $log) {
            $events[] = [
                'id' => $log->id,
                'category' => $log->category,
                'action' => $log->action,
                'actor_name' => $log->actor_name,
                'actor_role' => $log->actor_role,
                'subject_label' => $log->subject_label,
                'summary' => $log->summary,
                'created_at' => $log->created_at?->toIso8601String(),
            ];

            if (count($cards) < 4) {
                $cards[] = [
                    'type' => 'audit',
                    'id' => $log->id,
                    'asset_tag' => strtoupper((string) $log->category),
                    'name' => $log->subject_label ?: ucfirst((string) $log->action),
                    'specs' => $log->summary,
                    'location' => $log->actor_name ?: 'System',
                    'status' => $log->category,
                    'action_url' => '/audit-logs',
                    'meta' => $log->created_at?->diffForHumans() ?? 'Recent',
                ];
            }
        }

        return (string) json_encode([
            'tool' => $this->name(),
            'summary_label' => "{$totalMatched} audit events",
            'window_days' => $days,
            'total_matched' => $totalMatched,
            'events' => $events,
            'cards' => $cards,
        ]);
    }

    /**
     * Get the tool's schema definition.
     */
    public function schema(JsonSchema $schema): array
    {
        return [
            'category' => $schema->string()->description('Filter by audit category (asset, custody, procurement, contract, vendor, license, maintenance, stockroom, gdpr, rbac, system).'),
            'query' => $schema->string()->description('Search summary, actor name, subject label, or action.'),
            'days' => $schema->integer()->description('Number of days back to inspect (1-90, default 14).'),
            'limit' => $schema->integer()->description('Maximum audit events to return (1-25, default 15).'),
        ];
    }
}
