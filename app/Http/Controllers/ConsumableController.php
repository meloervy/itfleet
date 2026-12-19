<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\Consumable;
use App\Models\ConsumableTransaction;
use App\Models\Employee;
use App\Models\Stockroom;
use App\Services\AuditLogService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ConsumableController extends Controller
{
    public function index(Request $request): Response
    {
        $canViewFinancials = $request->user()?->role !== UserRole::Technician;
        $search = trim((string) $request->input('search', ''));
        $category = (string) $request->input('category', '');
        $stockroomId = (string) $request->input('stockroom_id', '');
        $lowStockOnly = $request->boolean('low_stock');

        $query = Consumable::query()->with('stockroom:id,code,name,location');

        if ($search !== '') {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('location', 'like', "%{$search}%");
            });
        }

        if ($category !== '') {
            $query->where('category', $category);
        }

        if ($stockroomId !== '') {
            $query->where('stockroom_id', (int) $stockroomId);
        }

        if ($lowStockOnly) {
            $query->whereColumn('qty_on_hand', '<=', 'min_threshold');
        }

        $consumables = $query
            ->orderByRaw('CASE WHEN qty_on_hand <= min_threshold THEN 0 ELSE 1 END')
            ->orderBy('name')
            ->paginate(20)
            ->withQueryString();

        if (! $canViewFinancials) {
            $consumables->getCollection()->transform(function (Consumable $item): Consumable {
                $item->unit_cost = null;

                return $item;
            });
        }

        $recentTransactions = ConsumableTransaction::query()
            ->with([
                'consumable:id,sku,name,category',
                'employee:id,name,department',
                'performedBy:id,name',
            ])
            ->orderByDesc('created_at')
            ->limit(25)
            ->get();

        $stockrooms = Stockroom::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'location']);

        $employees = Employee::query()
            ->whereNull('offboarded_at')
            ->orderBy('name')
            ->get(['id', 'name', 'department']);

        $totalValue = $canViewFinancials
            ? round((float) Consumable::query()
                ->selectRaw('COALESCE(SUM(qty_on_hand * COALESCE(unit_cost, 0)), 0) as total')
                ->value('total'), 2)
            : null;

        $stats = [
            'total_skus' => Consumable::count(),
            'total_units' => (int) Consumable::sum('qty_on_hand'),
            'low_stock_count' => Consumable::whereColumn('qty_on_hand', '<=', 'min_threshold')->count(),
            'out_of_stock_count' => Consumable::where('qty_on_hand', 0)->count(),
            'issued_30d' => (int) abs((int) ConsumableTransaction::where('type', 'issue')
                ->where('created_at', '>=', now()->subDays(30))
                ->sum('quantity_delta')),
            'total_value' => $totalValue,
            'financials_restricted' => ! $canViewFinancials,
        ];

        return Inertia::render('Consumables/Index', [
            'consumables' => $consumables,
            'recent_transactions' => $recentTransactions,
            'stockrooms' => $stockrooms,
            'employees' => $employees,
            'categories' => Consumable::CATEGORIES,
            'stats' => $stats,
            'filters' => [
                'search' => $search,
                'category' => $category,
                'stockroom_id' => $stockroomId,
                'low_stock' => $lowStockOnly,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'sku' => ['nullable', 'string', 'max:40', 'unique:consumables,sku'],
            'name' => ['required', 'string', 'max:150'],
            'category' => ['required', Rule::in(Consumable::CATEGORIES)],
            'brand' => ['nullable', 'string', 'max:100'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'location' => ['nullable', 'string', 'max:150'],
            'qty_on_hand' => ['required', 'integer', 'min:0', 'max:100000'],
            'min_threshold' => ['required', 'integer', 'min:0', 'max:10000'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $consumable = DB::transaction(function () use ($validated, $request): Consumable {
            $sku = trim((string) ($validated['sku'] ?? ''));
            if ($sku === '') {
                $sku = $this->generateSku();
            }

            $stockroom = ! empty($validated['stockroom_id'])
                ? Stockroom::find((int) $validated['stockroom_id'])
                : null;
            $location = trim((string) ($validated['location'] ?? ''))
                ?: ($stockroom?->location ?: $stockroom?->name);

            $item = Consumable::create([
                'sku' => $sku,
                'name' => trim($validated['name']),
                'category' => $validated['category'],
                'brand' => $validated['brand'] ?? null,
                'stockroom_id' => $stockroom?->id,
                'location' => $location,
                'qty_on_hand' => (int) $validated['qty_on_hand'],
                'min_threshold' => (int) $validated['min_threshold'],
                'unit_cost' => $validated['unit_cost'] ?? null,
                'notes' => $validated['notes'] ?? null,
            ]);

            if ($item->qty_on_hand > 0) {
                ConsumableTransaction::create([
                    'consumable_id' => $item->id,
                    'performed_by_user_id' => $request->user()?->id,
                    'type' => 'restock',
                    'quantity_delta' => $item->qty_on_hand,
                    'qty_after' => $item->qty_on_hand,
                    'notes' => 'Initial stock intake.',
                ]);
            }

            return $item;
        });

        Cache::forget('itfleet:nav_counts');

        AuditLogService::record(
            category: 'stockroom',
            action: 'consumable.created',
            summary: "Added consumable {$consumable->sku} ({$consumable->name}) with qty {$consumable->qty_on_hand}",
            subject: $consumable,
            subjectLabel: "{$consumable->sku} ({$consumable->name})",
            metadata: [
                'category' => $consumable->category,
                'qty_on_hand' => $consumable->qty_on_hand,
                'min_threshold' => $consumable->min_threshold,
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "Consumable {$consumable->sku} ({$consumable->name}) added.");
    }

    public function update(Request $request, Consumable $consumable): RedirectResponse
    {
        $validated = $request->validate([
            'sku' => ['required', 'string', 'max:40', Rule::unique('consumables', 'sku')->ignore($consumable->id)],
            'name' => ['required', 'string', 'max:150'],
            'category' => ['required', Rule::in(Consumable::CATEGORIES)],
            'brand' => ['nullable', 'string', 'max:100'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'location' => ['nullable', 'string', 'max:150'],
            'min_threshold' => ['required', 'integer', 'min:0', 'max:10000'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $stockroom = ! empty($validated['stockroom_id'])
            ? Stockroom::find((int) $validated['stockroom_id'])
            : null;
        $location = trim((string) ($validated['location'] ?? ''))
            ?: ($stockroom?->location ?: $stockroom?->name);

        $consumable->update([
            'sku' => trim($validated['sku']),
            'name' => trim($validated['name']),
            'category' => $validated['category'],
            'brand' => $validated['brand'] ?? null,
            'stockroom_id' => $stockroom?->id,
            'location' => $location,
            'min_threshold' => (int) $validated['min_threshold'],
            'unit_cost' => $validated['unit_cost'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);

        Cache::forget('itfleet:nav_counts');

        AuditLogService::record(
            category: 'stockroom',
            action: 'consumable.updated',
            summary: "Updated consumable {$consumable->sku} ({$consumable->name})",
            subject: $consumable,
            subjectLabel: "{$consumable->sku} ({$consumable->name})",
            metadata: ['min_threshold' => $consumable->min_threshold],
            request: $request,
        );

        return redirect()->back()->with('success', "Consumable {$consumable->sku} updated.");
    }

    public function destroy(Request $request, Consumable $consumable): RedirectResponse
    {
        $label = "{$consumable->sku} ({$consumable->name})";
        $consumable->delete();

        Cache::forget('itfleet:nav_counts');

        AuditLogService::record(
            category: 'stockroom',
            action: 'consumable.deleted',
            summary: "Removed consumable {$label}",
            subjectLabel: $label,
            request: $request,
        );

        return redirect()->back()->with('success', "Consumable {$label} removed.");
    }

    public function adjust(Request $request, Consumable $consumable): RedirectResponse
    {
        $validated = $request->validate([
            'type' => ['required', Rule::in(['issue', 'restock', 'return'])],
            'quantity' => ['required', 'integer', 'min:1', 'max:10000'],
            'employee_id' => [
                Rule::requiredIf($request->input('type') === 'issue'),
                'nullable',
                'integer',
                'exists:employees,id',
            ],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $type = (string) $validated['type'];
        $quantity = (int) $validated['quantity'];
        $employee = ! empty($validated['employee_id'])
            ? Employee::find((int) $validated['employee_id'])
            : null;

        $tx = DB::transaction(function () use ($consumable, $type, $quantity, $employee, $validated, $request): ConsumableTransaction {
            /** @var Consumable $locked */
            $locked = Consumable::whereKey($consumable->id)->lockForUpdate()->firstOrFail();

            if ($type === 'issue' && $locked->qty_on_hand < $quantity) {
                throw ValidationException::withMessages([
                    'quantity' => "Insufficient stock: only {$locked->qty_on_hand} unit(s) available.",
                ]);
            }

            $delta = $type === 'issue' ? -$quantity : $quantity;
            $newQty = $locked->qty_on_hand + $delta;

            $locked->update(['qty_on_hand' => $newQty]);

            return ConsumableTransaction::create([
                'consumable_id' => $locked->id,
                'employee_id' => $employee?->id,
                'performed_by_user_id' => $request->user()?->id,
                'type' => $type,
                'quantity_delta' => $delta,
                'qty_after' => $newQty,
                'notes' => $validated['notes'] ?? null,
            ]);
        });

        Cache::forget('itfleet:nav_counts');

        $consumable->refresh();
        $actionSummary = match ($type) {
            'issue' => "Issued {$quantity}× {$consumable->sku} ({$consumable->name}) to ".($employee?->name ?? 'employee')." (remaining: {$tx->qty_after})",
            'return' => "Returned {$quantity}× {$consumable->sku} ({$consumable->name})".($employee ? " from {$employee->name}" : '')." (on hand: {$tx->qty_after})",
            default => "Restocked +{$quantity}× {$consumable->sku} ({$consumable->name}) (on hand: {$tx->qty_after})",
        };

        AuditLogService::record(
            category: 'stockroom',
            action: "consumable.{$type}",
            summary: $actionSummary,
            subject: $consumable,
            subjectLabel: "{$consumable->sku} ({$consumable->name})",
            metadata: [
                'transaction_id' => $tx->id,
                'type' => $type,
                'quantity_delta' => $tx->quantity_delta,
                'qty_after' => $tx->qty_after,
                'employee_id' => $employee?->id,
                'employee_name' => $employee?->name,
            ],
            request: $request,
        );

        return redirect()->back()->with('success', $actionSummary.'.');
    }

    private function generateSku(): string
    {
        $seq = Consumable::count() + 1;
        do {
            $candidate = sprintf('CON-%04d', $seq);
            $seq++;
        } while (Consumable::where('sku', $candidate)->exists());

        return $candidate;
    }
}
