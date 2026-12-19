<?php

namespace App\Ai\Tools;

use App\Models\Contract;
use App\Models\PurchaseOrder;
use App\Models\Vendor;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

class ProcurementAndContractsTool implements Tool
{
    public function __construct(
        private readonly bool $canViewFinancials = true,
    ) {}

    public function name(): string
    {
        return 'inspect_procurement_and_contracts';
    }

    /**
     * Get the description of the tool's purpose.
     */
    public function description(): Stringable|string
    {
        return 'Inspect purchase orders (POs), approved vendors & SLAs, and enterprise vendor/support/SaaS contracts including renewal dates and notice windows.';
    }

    /**
     * Execute the read-only procurement, vendors & contracts query.
     */
    public function handle(Request $request): Stringable|string
    {
        $limit = max(1, min(25, (int) ($request['limit'] ?? 12)));
        $focus = strtolower((string) ($request['focus'] ?? 'all'));
        $search = trim((string) ($request['query'] ?? ''));
        $status = strtolower(trim((string) ($request['status'] ?? '')));
        $expiringDays = max(1, (int) ($request['expiring_within_days'] ?? 60));

        $purchaseOrders = [];
        $contracts = [];
        $vendors = [];
        $cards = [];

        if (in_array($focus, ['all', 'purchase_orders'], true)) {
            $poQuery = PurchaseOrder::with(['vendor', 'items'])
                ->orderByDesc('order_date')
                ->orderByDesc('id');

            if ($search !== '') {
                $poQuery->where(function ($q) use ($search): void {
                    $q->where('po_number', 'like', "%{$search}%")
                        ->orWhere('title', 'like', "%{$search}%")
                        ->orWhere('department', 'like', "%{$search}%")
                        ->orWhereHas('vendor', fn ($vq) => $vq->where('name', 'like', "%{$search}%"));
                });
            }
            if ($status !== '') {
                $poQuery->where('status', $status);
            }

            foreach ($poQuery->limit($limit)->get() as $po) {
                $itemCount = (int) $po->items->sum('quantity');
                $receivedCount = (int) $po->items->sum('received_quantity');

                $entry = [
                    'id' => $po->id,
                    'po_number' => $po->po_number,
                    'title' => $po->title,
                    'vendor' => $po->vendor?->name,
                    'department' => $po->department,
                    'cost_center' => $po->cost_center,
                    'status' => $po->status,
                    'order_date' => $po->order_date?->toDateString(),
                    'expected_delivery_date' => $po->expected_delivery_date?->toDateString(),
                    'items_ordered' => $itemCount,
                    'items_received' => $receivedCount,
                ];

                if ($this->canViewFinancials) {
                    $entry['total_amount_php'] = (float) ($po->total_amount ?? 0);
                }

                $purchaseOrders[] = $entry;

                if (count($cards) < 6) {
                    $cards[] = [
                        'type' => 'procurement',
                        'id' => $po->id,
                        'asset_tag' => $po->po_number,
                        'name' => $po->title,
                        'specs' => ($po->vendor?->name ?? 'Vendor')." · {$receivedCount}/{$itemCount} received",
                        'location' => $po->department ?: 'Procurement',
                        'status' => $po->status,
                        'action_url' => '/procurement',
                        'meta' => strtoupper(str_replace('_', ' ', (string) $po->status)),
                    ];
                }
            }
        }

        if (in_array($focus, ['all', 'contracts'], true)) {
            $contractQuery = Contract::with(['vendor', 'owner'])
                ->orderBy('end_date')
                ->orderBy('id');

            if ($search !== '') {
                $contractQuery->where(function ($q) use ($search): void {
                    $q->where('contract_number', 'like', "%{$search}%")
                        ->orWhere('title', 'like', "%{$search}%")
                        ->orWhere('contract_type', 'like', "%{$search}%")
                        ->orWhereHas('vendor', fn ($vq) => $vq->where('name', 'like', "%{$search}%"));
                });
            }
            if ($status !== '') {
                $contractQuery->where('status', $status);
            }
            if (! empty($request['expiring_within_days'])) {
                $contractQuery->whereNotNull('end_date')
                    ->whereDate('end_date', '>=', now()->toDateString())
                    ->whereDate('end_date', '<=', now()->addDays($expiringDays)->toDateString());
            }

            foreach ($contractQuery->limit($limit)->get() as $contract) {
                $entry = [
                    'id' => $contract->id,
                    'contract_number' => $contract->contract_number,
                    'title' => $contract->title,
                    'vendor' => $contract->vendor?->name,
                    'contract_type' => $contract->contract_type,
                    'status' => $contract->status,
                    'start_date' => $contract->start_date?->toDateString(),
                    'end_date' => $contract->end_date?->toDateString(),
                    'days_until_expiry' => $contract->days_until_expiry,
                    'notice_days' => $contract->notice_days,
                    'opt_out_deadline' => $contract->opt_out_deadline,
                    'is_within_notice_window' => (bool) $contract->is_within_notice_window,
                    'auto_renew' => (bool) $contract->auto_renew,
                    'owner' => $contract->owner?->name,
                ];

                if ($this->canViewFinancials) {
                    $entry['annual_value_php'] = (float) ($contract->annual_value ?? 0);
                }

                $contracts[] = $entry;

                if (count($cards) < 6) {
                    $days = $contract->days_until_expiry;
                    $cards[] = [
                        'type' => 'contract',
                        'id' => $contract->id,
                        'asset_tag' => $contract->contract_number,
                        'name' => $contract->title,
                        'specs' => ($contract->vendor?->name ?? 'Vendor').' · '.strtoupper((string) $contract->contract_type).($contract->auto_renew ? ' · Auto-renew' : ''),
                        'location' => $contract->end_date ? "Ends {$contract->end_date->toDateString()}" : 'Open term',
                        'status' => $contract->status,
                        'action_url' => '/contracts',
                        'meta' => $days !== null ? ($days < 0 ? abs($days).'d overdue' : "{$days}d left") : ucfirst((string) $contract->status),
                    ];
                }
            }
        }

        if (in_array($focus, ['all', 'vendors'], true)) {
            $vendorQuery = Vendor::withCount('purchaseOrders')->orderBy('name');

            if ($search !== '') {
                $vendorQuery->where(function ($q) use ($search): void {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('code', 'like', "%{$search}%")
                        ->orWhere('category', 'like', "%{$search}%");
                });
            }
            if ($status !== '') {
                $vendorQuery->where('status', $status);
            }

            foreach ($vendorQuery->limit($limit)->get() as $vendor) {
                $vendors[] = [
                    'id' => $vendor->id,
                    'name' => $vendor->name,
                    'code' => $vendor->code,
                    'category' => $vendor->category,
                    'status' => $vendor->status,
                    'contract_sla' => $vendor->contract_sla,
                    'payment_terms' => $vendor->payment_terms,
                    'purchase_orders_count' => (int) ($vendor->purchase_orders_count ?? 0),
                ];
            }
        }

        $openPoCount = PurchaseOrder::whereNotIn('status', ['received', 'cancelled'])->count();
        $expiringContractsCount = Contract::whereIn('status', ['active', 'expiring_soon'])
            ->whereNotNull('end_date')
            ->whereDate('end_date', '>=', now()->toDateString())
            ->whereDate('end_date', '<=', now()->addDays($expiringDays)->toDateString())
            ->count();

        return (string) json_encode([
            'tool' => $this->name(),
            'summary_label' => "{$openPoCount} open POs · {$expiringContractsCount} contracts renewing",
            'totals' => [
                'total_purchase_orders' => PurchaseOrder::count(),
                'open_purchase_orders' => $openPoCount,
                'total_vendors' => Vendor::count(),
                'total_contracts' => Contract::count(),
                'expiring_contracts_within_window' => $expiringContractsCount,
            ],
            'financials_hidden' => ! $this->canViewFinancials,
            'purchase_orders' => $purchaseOrders,
            'contracts' => $contracts,
            'vendors' => $vendors,
            'cards' => $cards,
        ]);
    }

    /**
     * Get the tool's schema definition.
     */
    public function schema(JsonSchema $schema): array
    {
        return [
            'focus' => $schema->string()->enum(['all', 'purchase_orders', 'contracts', 'vendors'])->description('Focus on purchase orders, contracts, vendors, or all.'),
            'query' => $schema->string()->description('Search PO number, contract number, title, vendor name, or department.'),
            'status' => $schema->string()->description('Filter by status (e.g., submitted, ordered, partially_received, active, expiring_soon, preferred).'),
            'expiring_within_days' => $schema->integer()->description('Find contracts expiring within N days from today (e.g., 30, 60, 90).'),
            'limit' => $schema->integer()->description('Maximum rows per section (1-25, default 12).'),
        ];
    }
}
