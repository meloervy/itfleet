<?php

namespace App\Ai\Tools;

use App\Models\Stockroom;
use App\Models\StockroomTransfer;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

class StockroomsAndTransfersTool implements Tool
{
    public function name(): string
    {
        return 'inspect_stockrooms_and_transfers';
    }

    /**
     * Get the description of the tool's purpose.
     */
    public function description(): Stringable|string
    {
        return 'Inspect physical IT stockroom hubs, available vs assigned stock counts, low-stock threshold alerts, and inter-stockroom hardware transfers.';
    }

    /**
     * Execute the read-only stockrooms & transfers query.
     */
    public function handle(Request $request): Stringable|string
    {
        $limit = max(1, min(25, (int) ($request['limit'] ?? 12)));
        $search = trim((string) ($request['query'] ?? ''));
        $lowStockOnly = filter_var($request['low_stock_only'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $includeTransfers = filter_var($request['include_transfers'] ?? true, FILTER_VALIDATE_BOOLEAN);

        $stockroomQuery = Stockroom::query()
            ->withCount([
                'devices',
                'devices as available_devices_count' => fn ($q) => $q
                    ->where('status', 'available')
                    ->whereNotIn('condition', ['needs_repair', 'retired']),
            ])
            ->orderBy('name');

        if ($search !== '') {
            $stockroomQuery->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('location', 'like', "%{$search}%")
                    ->orWhere('region', 'like', "%{$search}%")
                    ->orWhere('manager_name', 'like', "%{$search}%");
            });
        }

        $allStockrooms = $stockroomQuery->get();
        $totalStockrooms = Stockroom::count();
        $lowStockCount = 0;

        $stockrooms = [];
        $cards = [];

        foreach ($allStockrooms as $stockroom) {
            $availableCount = (int) ($stockroom->available_devices_count ?? 0);
            $threshold = (int) $stockroom->min_stock_threshold;
            $isLow = (bool) $stockroom->is_active && $availableCount < $threshold;

            if ($isLow) {
                $lowStockCount++;
            }

            if ($lowStockOnly && ! $isLow) {
                continue;
            }

            if (count($stockrooms) >= $limit) {
                continue;
            }

            $stockrooms[] = [
                'id' => $stockroom->id,
                'name' => $stockroom->name,
                'code' => $stockroom->code,
                'location' => $stockroom->location,
                'region' => $stockroom->region,
                'manager_name' => $stockroom->manager_name,
                'is_active' => (bool) $stockroom->is_active,
                'total_devices' => (int) ($stockroom->devices_count ?? 0),
                'available_devices' => $availableCount,
                'min_stock_threshold' => $threshold,
                'is_low_stock' => $isLow,
            ];

            if (count($cards) < 6) {
                $cards[] = [
                    'type' => 'stockroom',
                    'id' => $stockroom->id,
                    'asset_tag' => $stockroom->code ?: 'HUB',
                    'name' => $stockroom->name,
                    'specs' => "{$availableCount} available / {$stockroom->devices_count} total · Min threshold: {$threshold}",
                    'location' => trim(($stockroom->location ?? '').($stockroom->region ? " ({$stockroom->region})" : '')),
                    'status' => $isLow ? 'low_stock' : 'healthy',
                    'action_url' => '/stockrooms',
                    'meta' => $isLow ? 'Below Threshold' : 'Stock Healthy',
                ];
            }
        }

        $transfers = [];
        $inTransitCount = StockroomTransfer::where('status', 'in_transit')->count();

        if ($includeTransfers) {
            $transferQuery = StockroomTransfer::with(['device', 'fromStockroom', 'toStockroom'])
                ->orderByDesc('shipped_at')
                ->orderByDesc('id');

            if ($search !== '') {
                $transferQuery->where(function ($q) use ($search): void {
                    $q->whereHas('device', function ($dq) use ($search): void {
                        $dq->where('asset_tag', 'like', "%{$search}%")
                            ->orWhere('brand', 'like', "%{$search}%")
                            ->orWhere('model', 'like', "%{$search}%");
                    })
                        ->orWhereHas('fromStockroom', fn ($sq) => $sq->where('name', 'like', "%{$search}%")->orWhere('code', 'like', "%{$search}%"))
                        ->orWhereHas('toStockroom', fn ($sq) => $sq->where('name', 'like', "%{$search}%")->orWhere('code', 'like', "%{$search}%"));
                });
            }

            foreach ($transferQuery->limit($limit)->get() as $transfer) {
                $transfers[] = [
                    'id' => $transfer->id,
                    'status' => $transfer->status,
                    'asset_tag' => $transfer->device?->asset_tag,
                    'device_name' => $transfer->device ? trim("{$transfer->device->brand} {$transfer->device->model}") : 'Hardware Asset',
                    'from_stockroom' => $transfer->fromStockroom?->name,
                    'to_stockroom' => $transfer->toStockroom?->name,
                    'shipped_at' => $transfer->shipped_at?->toDateString(),
                    'received_at' => $transfer->received_at?->toDateString(),
                    'notes' => $transfer->notes,
                ];
            }
        }

        return (string) json_encode([
            'tool' => $this->name(),
            'summary_label' => count($stockrooms).' hubs · '.$inTransitCount.' in transit',
            'totals' => [
                'total_stockrooms' => $totalStockrooms,
                'low_stock_count' => $lowStockCount,
                'in_transit_transfers' => $inTransitCount,
            ],
            'stockrooms' => $stockrooms,
            'transfers' => $transfers,
            'cards' => $cards,
        ]);
    }

    /**
     * Get the tool's schema definition.
     */
    public function schema(JsonSchema $schema): array
    {
        return [
            'query' => $schema->string()->description('Search stockroom name, code, city, region, manager, or transfer asset tag.'),
            'low_stock_only' => $schema->boolean()->description('Set true to return only stockrooms below their minimum stock threshold.'),
            'include_transfers' => $schema->boolean()->description('Include recent and in-transit stockroom transfers (default true).'),
            'limit' => $schema->integer()->description('Maximum stockrooms and transfers to return (1-25, default 12).'),
        ];
    }
}
