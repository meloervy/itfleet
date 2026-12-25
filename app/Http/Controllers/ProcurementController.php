<?php

namespace App\Http\Controllers;

use App\Http\Requests\StorePurchaseOrderRequest;
use App\Models\Device;
use App\Models\LifecycleEvent;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\SoftwareLicense;
use App\Models\Stockroom;
use App\Models\Vendor;
use App\Services\AuditLogService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProcurementController extends Controller
{
    public function index(Request $request): Response
    {
        $canViewFinancials = $request->user()?->canViewFinancials() ?? false;
        $tab = in_array($request->input('tab'), ['orders', 'vendors'], true)
            ? (string) $request->input('tab')
            : 'orders';
        $search = trim((string) $request->input('search', ''));
        $statusFilter = (string) $request->input('status', '');

        $ordersQuery = PurchaseOrder::query()
            ->with([
                'vendor:id,name,code,contract_sla',
                'requester:id,name',
                'approver:id,name',
                'items',
            ]);

        if ($search !== '' && $tab === 'orders') {
            $ordersQuery->where(function ($q) use ($search): void {
                $q->where('po_number', 'like', "%{$search}%")
                    ->orWhere('title', 'like', "%{$search}%")
                    ->orWhere('department', 'like', "%{$search}%")
                    ->orWhereHas('vendor', fn ($vq) => $vq->where('name', 'like', "%{$search}%"));
            });
        }

        if ($statusFilter !== '' && $tab === 'orders') {
            $ordersQuery->where('status', $statusFilter);
        }

        $orders = $ordersQuery->orderByDesc('created_at')->paginate(12)->withQueryString();

        if (! $canViewFinancials) {
            $orders->getCollection()->transform(function (PurchaseOrder $order): PurchaseOrder {
                $order->total_amount = null;
                $order->items->transform(function (PurchaseOrderItem $item): PurchaseOrderItem {
                    $item->unit_cost = null;

                    return $item;
                });

                return $order;
            });
        }

        $vendorsQuery = Vendor::query()
            ->withCount('purchaseOrders')
            ->withSum('purchaseOrders', 'total_amount');

        if ($search !== '' && $tab === 'vendors') {
            $vendorsQuery->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('contact_name', 'like', "%{$search}%")
                    ->orWhere('contact_email', 'like', "%{$search}%");
            });
        }

        if ($statusFilter !== '' && $tab === 'vendors') {
            $vendorsQuery->where('status', $statusFilter);
        }

        $vendors = $vendorsQuery->orderBy('name')->get()->map(function (Vendor $vendor) use ($canViewFinancials): array {
            return [
                'id' => $vendor->id,
                'name' => $vendor->name,
                'code' => $vendor->code,
                'category' => $vendor->category,
                'contact_name' => $vendor->contact_name,
                'contact_email' => $vendor->contact_email,
                'contact_phone' => $vendor->contact_phone,
                'website' => $vendor->website,
                'account_number' => $vendor->account_number,
                'contract_sla' => $vendor->contract_sla,
                'payment_terms' => $vendor->payment_terms,
                'status' => $vendor->status,
                'notes' => $vendor->notes,
                'purchase_orders_count' => (int) $vendor->purchase_orders_count,
                'total_spend' => $canViewFinancials ? round((float) ($vendor->purchase_orders_sum_total_amount ?? 0), 2) : null,
            ];
        });

        $allVendors = Vendor::query()
            ->whereIn('status', ['active', 'preferred'])
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'category']);

        $stockroomOptions = Stockroom::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'location']);

        $stats = [
            'open_orders' => PurchaseOrder::whereIn('status', ['draft', 'submitted', 'approved', 'ordered', 'partially_received'])->count(),
            'pending_approval' => PurchaseOrder::where('status', 'submitted')->count(),
            'received_orders' => PurchaseOrder::where('status', 'received')->count(),
            'active_vendors' => Vendor::whereIn('status', ['active', 'preferred'])->count(),
            'total_po_spend' => $canViewFinancials
                ? round((float) PurchaseOrder::where('status', '!=', 'cancelled')->sum('total_amount'), 2)
                : null,
            'financials_restricted' => ! $canViewFinancials,
        ];

        return Inertia::render('Procurement/Index', [
            'orders' => $orders,
            'vendors' => $vendors,
            'vendor_options' => $allVendors,
            'stockroom_options' => $stockroomOptions,
            'stats' => $stats,
            'filters' => [
                'tab' => $tab,
                'search' => $search,
                'status' => $statusFilter,
            ],
        ]);
    }

    public function storeVendor(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150', 'unique:vendors,name'],
            'code' => ['nullable', 'string', 'max:40', 'unique:vendors,code'],
            'category' => ['required', Rule::in(Vendor::CATEGORIES)],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'contact_email' => ['nullable', 'email', 'max:150'],
            'contact_phone' => ['nullable', 'string', 'max:50'],
            'website' => ['nullable', 'string', 'max:255'],
            'account_number' => ['nullable', 'string', 'max:80'],
            'contract_sla' => ['nullable', 'string', 'max:120'],
            'payment_terms' => ['nullable', 'string', 'max:60'],
            'status' => ['required', Rule::in(Vendor::STATUSES)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if (empty($validated['code'])) {
            $prefix = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', substr($validated['name'], 0, 4)) ?: 'VND');
            $validated['code'] = "VND-{$prefix}-".str_pad((string) (Vendor::count() + 1), 2, '0', STR_PAD_LEFT);
        }

        $vendor = Vendor::create($validated);

        AuditLogService::record(
            category: 'vendor',
            action: 'vendor.created',
            summary: "Added vendor {$vendor->name} ({$vendor->code})",
            subject: $vendor,
            subjectLabel: $vendor->name,
            metadata: ['category' => $vendor->category, 'status' => $vendor->status, 'sla' => $vendor->contract_sla],
            request: $request,
        );

        return redirect()->back()->with('success', "Vendor {$vendor->name} registered.");
    }

    public function updateVendor(Request $request, Vendor $vendor): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150', Rule::unique('vendors', 'name')->ignore($vendor->id)],
            'code' => ['nullable', 'string', 'max:40', Rule::unique('vendors', 'code')->ignore($vendor->id)],
            'category' => ['required', Rule::in(Vendor::CATEGORIES)],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'contact_email' => ['nullable', 'email', 'max:150'],
            'contact_phone' => ['nullable', 'string', 'max:50'],
            'website' => ['nullable', 'string', 'max:255'],
            'account_number' => ['nullable', 'string', 'max:80'],
            'contract_sla' => ['nullable', 'string', 'max:120'],
            'payment_terms' => ['nullable', 'string', 'max:60'],
            'status' => ['required', Rule::in(Vendor::STATUSES)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $vendor->update($validated);

        AuditLogService::record(
            category: 'vendor',
            action: 'vendor.updated',
            summary: "Updated vendor {$vendor->name}",
            subject: $vendor,
            subjectLabel: $vendor->name,
            metadata: ['status' => $vendor->status, 'sla' => $vendor->contract_sla],
            request: $request,
        );

        return redirect()->back()->with('success', "Vendor {$vendor->name} updated.");
    }

    public function destroyVendor(Request $request, Vendor $vendor): RedirectResponse
    {
        if ($vendor->purchaseOrders()->exists()) {
            return redirect()->back()->with('error', "Cannot delete {$vendor->name}: vendor has linked purchase orders.");
        }

        $name = $vendor->name;
        $vendor->delete();

        AuditLogService::record(
            category: 'vendor',
            action: 'vendor.deleted',
            summary: "Removed vendor {$name}",
            subjectLabel: $name,
            request: $request,
        );

        return redirect()->back()->with('success', "Vendor {$name} removed.");
    }

    public function storeOrder(StorePurchaseOrderRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $order = DB::transaction(function () use ($validated, $request): PurchaseOrder {
            $poNumber = ! empty($validated['po_number'])
                ? trim($validated['po_number'])
                : $this->generatePoNumber();

            $order = PurchaseOrder::create([
                'po_number' => $poNumber,
                'vendor_id' => $validated['vendor_id'],
                'requested_by_user_id' => $request->user()?->id,
                'title' => $validated['title'],
                'department' => $validated['department'] ?? null,
                'cost_center' => $validated['cost_center'] ?? null,
                'status' => $validated['status'] ?? 'submitted',
                'order_date' => $validated['order_date'] ?? now()->toDateString(),
                'expected_delivery_date' => $validated['expected_delivery_date'] ?? null,
                'notes' => $validated['notes'] ?? null,
            ]);

            foreach ($validated['items'] as $itemData) {
                $order->items()->create([
                    'item_type' => $itemData['item_type'],
                    'device_type' => $itemData['item_type'] === 'hardware'
                        ? ($itemData['device_type'] ?? 'laptop')
                        : null,
                    'brand' => $itemData['brand'] ?? null,
                    'model' => $itemData['model'],
                    'description' => $itemData['description'] ?? null,
                    'quantity' => (int) $itemData['quantity'],
                    'received_quantity' => 0,
                    'unit_cost' => (float) $itemData['unit_cost'],
                    'warranty_months' => $itemData['warranty_months'] ?? 36,
                    'specs' => $itemData['specs'] ?? null,
                ]);
            }

            $order->recalculateTotal();

            return $order->load('vendor');
        });

        AuditLogService::record(
            category: 'procurement',
            action: 'po.created',
            summary: "Created purchase order {$order->po_number} ({$order->title}) with {$order->vendor?->name}",
            subject: $order,
            subjectLabel: "{$order->po_number} ({$order->title})",
            metadata: [
                'vendor' => $order->vendor?->name,
                'total_amount' => $order->total_amount,
                'status' => $order->status,
                'line_items_count' => count($validated['items']),
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "Purchase Order {$order->po_number} created.");
    }

    public function updateOrderStatus(Request $request, PurchaseOrder $purchaseOrder): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:draft,submitted,approved,ordered,cancelled'],
        ]);

        $target = $validated['status'];
        $current = $purchaseOrder->status;

        $allowed = match ($current) {
            'draft' => ['submitted', 'approved', 'cancelled'],
            'submitted' => ['approved', 'draft', 'cancelled'],
            'approved' => ['ordered', 'cancelled'],
            'ordered' => ['cancelled'],
            default => [],
        };

        if (! in_array($target, $allowed, true)) {
            return redirect()->back()->with('error', "Cannot transition {$purchaseOrder->po_number} from {$current} to {$target}.");
        }

        $updates = ['status' => $target];
        if ($target === 'approved') {
            $updates['approved_by_user_id'] = $request->user()?->id;
        }
        if ($target === 'ordered' && ! $purchaseOrder->order_date) {
            $updates['order_date'] = now()->toDateString();
        }

        $purchaseOrder->update($updates);

        AuditLogService::record(
            category: 'procurement',
            action: "po.{$target}",
            summary: "Updated {$purchaseOrder->po_number} status from {$current} to {$target}",
            subject: $purchaseOrder,
            subjectLabel: "{$purchaseOrder->po_number} ({$purchaseOrder->title})",
            metadata: ['from_status' => $current, 'to_status' => $target],
            request: $request,
        );

        return redirect()->back()->with('success', "Purchase Order {$purchaseOrder->po_number} marked as {$target}.");
    }

    public function receiveOrder(Request $request, PurchaseOrder $purchaseOrder): RedirectResponse
    {
        if (! in_array($purchaseOrder->status, ['approved', 'ordered', 'partially_received'], true)) {
            return redirect()->back()->with('error', "Purchase Order {$purchaseOrder->po_number} must be approved or ordered before receiving into inventory.");
        }

        $validated = $request->validate([
            'quantities' => ['nullable', 'array'],
            'quantities.*' => ['integer', 'min:0'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'location' => ['nullable', 'string', 'max:120'],
            'serials' => ['nullable', 'array'],
            'serials.*' => ['nullable', 'array'],
            'serials.*.*' => ['nullable', 'string', 'max:120'],
            'barcodes' => ['nullable', 'array'],
            'barcodes.*' => ['nullable', 'array'],
            'barcodes.*.*' => ['nullable', 'string', 'max:120'],
        ]);

        $purchaseOrder->load(['items', 'vendor']);
        $stockroom = ! empty($validated['stockroom_id'])
            ? Stockroom::find((int) $validated['stockroom_id'])
            : null;
        $rawLocation = trim((string) ($validated['location'] ?? ''));
        $location = ($rawLocation !== '' && ($stockroom === null || $rawLocation !== 'Central Receiving Stockroom'))
            ? $rawLocation
            : ($stockroom?->location ?: $stockroom?->name ?: 'Central Receiving Stockroom');
        $requestedQuantities = $validated['quantities'] ?? null;
        $submittedSerials = $validated['serials'] ?? [];
        $submittedBarcodes = $validated['barcodes'] ?? [];

        $createdAssets = [];
        $createdLicenses = [];
        $receiveError = null;

        DB::transaction(function () use (
            $purchaseOrder,
            $requestedQuantities,
            $stockroom,
            $location,
            $submittedSerials,
            $submittedBarcodes,
            $request,
            &$createdAssets,
            &$createdLicenses,
            &$receiveError
        ): void {
            $lockedPo = PurchaseOrder::with('vendor')
                ->whereKey($purchaseOrder->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($lockedPo->status, ['approved', 'ordered', 'partially_received'], true)) {
                $receiveError = "Purchase Order {$lockedPo->po_number} must be approved or ordered before receiving into inventory.";

                return;
            }

            $lockedItems = PurchaseOrderItem::where('purchase_order_id', $lockedPo->id)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();
            $lockedPo->setRelation('items', $lockedItems);

            $this->validateUniqueReceivingIdentifiers($lockedPo, $requestedQuantities, $submittedSerials, $submittedBarcodes);

            $now = now();
            $vendorName = $lockedPo->vendor?->name ?? 'Enterprise Vendor';

            foreach ($lockedItems as $item) {
                $remaining = max(0, $item->quantity - $item->received_quantity);
                if ($remaining === 0) {
                    continue;
                }

                $toReceive = $requestedQuantities !== null && array_key_exists((string) $item->id, $requestedQuantities)
                    ? min($remaining, (int) $requestedQuantities[(string) $item->id])
                    : $remaining;

                if ($toReceive <= 0) {
                    continue;
                }

                if ($item->item_type === 'hardware') {
                    $deviceType = in_array($item->device_type, Device::ALL_TYPES, true)
                        ? $item->device_type
                        : 'laptop';
                    $isCompute = in_array($deviceType, Device::COMPUTE_TYPES, true);
                    $specs = is_array($item->specs) ? $item->specs : [];
                    $itemSerials = $submittedSerials[(string) $item->id] ?? [];
                    $itemBarcodes = $submittedBarcodes[(string) $item->id] ?? [];

                    for ($i = 0; $i < $toReceive; $i++) {
                        $tag = $this->generateReceivedAssetTag($deviceType);
                        $unitSerial = trim((string) ($itemSerials[$i] ?? ''));
                        $unitBarcode = trim((string) ($itemBarcodes[$i] ?? ''));

                        $device = Device::create([
                            'asset_tag' => $tag,
                            'serial_number' => $unitSerial !== '' ? $unitSerial : null,
                            'barcode' => $unitBarcode !== '' ? $unitBarcode : null,
                            'device_type' => $deviceType,
                            'brand' => $item->brand ?: 'Enterprise OEM',
                            'model' => $item->model,
                            'stockroom_id' => $stockroom?->id,
                            'location' => $location,
                            'cpu' => $isCompute ? ($specs['cpu'] ?? 'Enterprise Standard Processor') : null,
                            'cpu_tier' => $isCompute ? ($specs['cpu_tier'] ?? 'mid') : null,
                            'ram_gb' => $isCompute ? (int) ($specs['ram_gb'] ?? 16) : null,
                            'storage_type' => $isCompute ? ($specs['storage_type'] ?? 'SSD') : null,
                            'storage_gb' => $isCompute ? (int) ($specs['storage_gb'] ?? 512) : null,
                            'gpu_tier' => $isCompute ? ($specs['gpu_tier'] ?? 'integrated') : 'none',
                            'specifications' => ! $isCompute && ! empty($specs) ? $specs : null,
                            'year_acquired' => (int) $now->year,
                            'purchase_cost' => $item->unit_cost,
                            'purchase_date' => $now->toDateString(),
                            'depreciation_rate_percent' => 20.00,
                            'vendor' => $vendorName,
                            'warranty_start' => $now->toDateString(),
                            'warranty_expiry' => $item->warranty_months
                                ? $now->copy()->addMonths($item->warranty_months)->toDateString()
                                : null,
                            'contract_sla' => $lockedPo->vendor?->contract_sla,
                            'condition' => 'excellent',
                            'status' => 'available',
                            'lifecycle_stage' => 'acquisition',
                            'notes' => "Received via {$lockedPo->po_number} ({$lockedPo->title}).",
                        ]);

                        LifecycleEvent::create([
                            'device_id' => $device->id,
                            'from_stage' => 'procurement',
                            'to_stage' => 'acquisition',
                            'changed_by_user_id' => $request->user()?->id,
                            'notes' => "Received from {$vendorName} under {$lockedPo->po_number}.",
                            'created_at' => $now,
                        ]);

                        $createdAssets[] = $device->asset_tag;
                    }
                } else {
                    $license = SoftwareLicense::create([
                        'name' => $item->model,
                        'vendor' => $vendorName,
                        'category' => 'productivity',
                        'license_type' => 'saas',
                        'billing_cycle' => 'annual',
                        'total_seats' => $toReceive,
                        'cost_per_seat' => $item->unit_cost,
                        'purchase_date' => $now->toDateString(),
                        'renewal_date' => $item->warranty_months
                            ? $now->copy()->addMonths($item->warranty_months)->toDateString()
                            : $now->copy()->addYear()->toDateString(),
                        'status' => 'active',
                        'notes' => "Provisioned via {$lockedPo->po_number} ({$lockedPo->title}).",
                    ]);

                    $createdLicenses[] = "{$license->name} ({$toReceive} seats)";
                }

                $item->increment('received_quantity', $toReceive);
            }

            $lockedItems = PurchaseOrderItem::where('purchase_order_id', $lockedPo->id)->get();
            $allReceived = $lockedItems->every(
                fn (PurchaseOrderItem $item): bool => $item->received_quantity >= $item->quantity
            );

            $lockedPo->update([
                'status' => $allReceived ? 'received' : 'partially_received',
                'received_at' => $allReceived ? $now : $lockedPo->received_at,
            ]);
        });

        if ($receiveError !== null) {
            return redirect()->back()->with('error', $receiveError);
        }

        $receivedTotal = count($createdAssets) + count($createdLicenses);
        if ($receivedTotal === 0) {
            return redirect()->back()->with('error', 'No remaining items were selected for receiving.');
        }

        AuditLogService::record(
            category: 'procurement',
            action: 'po.received',
            summary: "Received {$purchaseOrder->po_number} into inventory (".count($createdAssets).' hardware units, '.count($createdLicenses).' license contracts)',
            subject: $purchaseOrder,
            subjectLabel: "{$purchaseOrder->po_number} ({$purchaseOrder->title})",
            metadata: [
                'status' => $purchaseOrder->fresh()->status,
                'stockroom_id' => $stockroom?->id,
                'location' => $location,
                'created_assets' => $createdAssets,
                'created_licenses' => $createdLicenses,
            ],
            request: $request,
        );

        return redirect()->back()->with(
            'success',
            "Received {$purchaseOrder->po_number}: ".count($createdAssets).' hardware asset(s) and '.count($createdLicenses).' license contract(s) added to inventory.'
        );
    }

    /**
     * Ensure any optional serial numbers or barcodes submitted at PO receiving are unique in the payload and database.
     *
     * @param  array<string|int, int>|null  $requestedQuantities
     * @param  array<string|int, array<int, string|null>>  $submittedSerials
     * @param  array<string|int, array<int, string|null>>  $submittedBarcodes
     */
    private function validateUniqueReceivingIdentifiers(
        PurchaseOrder $purchaseOrder,
        ?array $requestedQuantities,
        array $submittedSerials,
        array $submittedBarcodes
    ): void {
        $errors = [];
        $seenSerials = [];
        $seenBarcodes = [];

        foreach ($purchaseOrder->items as $item) {
            if ($item->item_type !== 'hardware') {
                continue;
            }

            $remaining = max(0, $item->quantity - $item->received_quantity);
            $toReceive = $requestedQuantities !== null && array_key_exists((string) $item->id, $requestedQuantities)
                ? min($remaining, (int) $requestedQuantities[(string) $item->id])
                : $remaining;

            if ($toReceive <= 0) {
                continue;
            }

            $itemKey = (string) $item->id;
            for ($i = 0; $i < $toReceive; $i++) {
                $serial = trim((string) ($submittedSerials[$itemKey][$i] ?? ''));
                $barcode = trim((string) ($submittedBarcodes[$itemKey][$i] ?? ''));

                if ($serial !== '') {
                    $normalized = mb_strtolower($serial);
                    if (isset($seenSerials[$normalized])) {
                        $errors["serials.{$itemKey}.{$i}"] = "Duplicate serial number '{$serial}' in receiving batch.";
                    } else {
                        $seenSerials[$normalized] = true;
                        if (Device::where('serial_number', $serial)->exists()) {
                            $errors["serials.{$itemKey}.{$i}"] = "Serial number '{$serial}' is already registered in inventory.";
                        }
                    }
                }

                if ($barcode !== '') {
                    $normalized = mb_strtolower($barcode);
                    if (isset($seenBarcodes[$normalized])) {
                        $errors["barcodes.{$itemKey}.{$i}"] = "Duplicate barcode '{$barcode}' in receiving batch.";
                    } else {
                        $seenBarcodes[$normalized] = true;
                        if (Device::where('barcode', $barcode)->exists()) {
                            $errors["barcodes.{$itemKey}.{$i}"] = "Barcode '{$barcode}' is already registered in inventory.";
                        }
                    }
                }
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function generatePoNumber(): string
    {
        $year = now()->year;
        $seq = PurchaseOrder::where('po_number', 'like', "PO-{$year}-%")->count() + 1;

        do {
            $candidate = sprintf('PO-%d-%04d', $year, $seq);
            $seq++;
        } while (PurchaseOrder::where('po_number', $candidate)->exists());

        return $candidate;
    }

    private function generateReceivedAssetTag(string $deviceType): string
    {
        $prefix = match ($deviceType) {
            'desktop' => 'DSK',
            'monitor' => 'MON',
            'mobile' => 'MOB',
            'peripheral' => 'PER',
            default => 'LAP',
        };

        $seq = Device::where('asset_tag', 'like', "{$prefix}-PO-%")->count() + 1;

        do {
            $candidate = sprintf('%s-PO-%04d', $prefix, $seq);
            $seq++;
        } while (Device::where('asset_tag', $candidate)->exists());

        return $candidate;
    }
}
