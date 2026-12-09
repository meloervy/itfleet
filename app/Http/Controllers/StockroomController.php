<?php

namespace App\Http\Controllers;

use App\Events\LowStockDetected;
use App\Models\Device;
use App\Models\Stockroom;
use App\Models\StockroomTransfer;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class StockroomController extends Controller
{
    public function index(Request $request): Response
    {
        $stockrooms = Stockroom::query()
            ->withCount([
                'devices',
                'devices as available_devices_count' => fn ($q) => $q
                    ->where('status', 'available')
                    ->whereNotIn('condition', ['needs_repair', 'retired']),
            ])
            ->orderBy('name')
            ->get()
            ->map(function (Stockroom $stockroom): array {
                $available = (int) $stockroom->available_devices_count;
                $isLowStock = $stockroom->is_active && $available < $stockroom->min_stock_threshold;

                return [
                    'id' => $stockroom->id,
                    'name' => $stockroom->name,
                    'code' => $stockroom->code,
                    'location' => $stockroom->location,
                    'region' => $stockroom->region,
                    'manager_name' => $stockroom->manager_name,
                    'min_stock_threshold' => $stockroom->min_stock_threshold,
                    'is_active' => $stockroom->is_active,
                    'notes' => $stockroom->notes,
                    'devices_count' => (int) $stockroom->devices_count,
                    'available_devices_count' => $available,
                    'is_low_stock' => $isLowStock,
                ];
            });

        $recentTransfers = StockroomTransfer::query()
            ->with([
                'device:id,asset_tag,brand,model,serial_number,device_type',
                'fromStockroom:id,name,code',
                'toStockroom:id,name,code',
                'initiator:id,name',
            ])
            ->orderByDesc('created_at')
            ->limit(20)
            ->get();

        $devices = Device::query()
            ->where('status', '!=', 'retired')
            ->with('stockroom:id,name,code')
            ->orderBy('asset_tag')
            ->get(['id', 'asset_tag', 'serial_number', 'barcode', 'brand', 'model', 'device_type', 'status', 'location', 'stockroom_id', 'last_audited_at']);

        $stats = [
            'total_stockrooms' => $stockrooms->count(),
            'active_stockrooms' => $stockrooms->where('is_active', true)->count(),
            'low_stock_rooms' => $stockrooms->where('is_low_stock', true)->count(),
            'in_transit_transfers' => StockroomTransfer::where('status', 'in_transit')->count(),
            'total_stocked_devices' => $stockrooms->sum('available_devices_count'),
        ];

        return Inertia::render('Stockrooms/Index', [
            'stockrooms' => $stockrooms,
            'recent_transfers' => $recentTransfers,
            'devices' => $devices,
            'stats' => $stats,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'code' => ['required', 'string', 'max:40', 'unique:stockrooms,code'],
            'location' => ['required', 'string', 'max:150'],
            'region' => ['nullable', 'string', 'max:80'],
            'manager_name' => ['nullable', 'string', 'max:120'],
            'min_stock_threshold' => ['required', 'integer', 'min:0', 'max:10000'],
            'is_active' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $stockroom = Stockroom::create($validated);

        return redirect()->back()->with('success', "Stockroom {$stockroom->name} ({$stockroom->code}) created.");
    }

    public function update(Request $request, Stockroom $stockroom): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'code' => ['required', 'string', 'max:40', Rule::unique('stockrooms', 'code')->ignore($stockroom->id)],
            'location' => ['required', 'string', 'max:150'],
            'region' => ['nullable', 'string', 'max:80'],
            'manager_name' => ['nullable', 'string', 'max:120'],
            'min_stock_threshold' => ['required', 'integer', 'min:0', 'max:10000'],
            'is_active' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $stockroom->update($validated);

        return redirect()->back()->with('success', "Stockroom {$stockroom->name} updated.");
    }

    public function destroy(Stockroom $stockroom): RedirectResponse
    {
        if ($stockroom->devices()->exists()) {
            return redirect()->back()->with('error', "Cannot delete {$stockroom->name}: stockroom still contains assigned devices.");
        }

        $name = $stockroom->name;
        $stockroom->delete();

        return redirect()->back()->with('success', "Stockroom {$name} removed.");
    }

    public function transfer(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'device_id' => ['required', 'integer', 'exists:devices,id'],
            'to_stockroom_id' => ['required', 'integer', 'exists:stockrooms,id'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $device = Device::findOrFail($validated['device_id']);
        $toStockroom = Stockroom::findOrFail($validated['to_stockroom_id']);

        if ($device->status === 'assigned') {
            return redirect()->back()->with('error', "Cannot transfer {$device->asset_tag}: asset is currently assigned to an employee.");
        }

        if ($device->stockroom_id !== null && (int) $device->stockroom_id === (int) $toStockroom->id) {
            return redirect()->back()->with('error', "Device {$device->asset_tag} is already in {$toStockroom->name}.");
        }

        $transfer = StockroomTransfer::create([
            'device_id' => $device->id,
            'from_stockroom_id' => $device->stockroom_id,
            'to_stockroom_id' => $toStockroom->id,
            'initiated_by_user_id' => $request->user()?->id,
            'status' => 'in_transit',
            'notes' => $validated['notes'] ?? null,
            'shipped_at' => now(),
        ]);

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.transfer_initiated',
            summary: "Initiated transfer of {$device->asset_tag} to {$toStockroom->name} ({$toStockroom->code})",
            subject: $transfer,
            subjectLabel: $device->asset_tag,
            metadata: [
                'device_id' => $device->id,
                'from_stockroom_id' => $device->stockroom_id,
                'to_stockroom_id' => $toStockroom->id,
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "Transfer initiated for {$device->asset_tag} to {$toStockroom->name}.");
    }

    public function completeTransfer(Request $request, StockroomTransfer $transfer): RedirectResponse
    {
        if ($transfer->status !== 'in_transit') {
            return redirect()->back()->with('error', 'Only in-transit transfers can be completed.');
        }

        $transfer->load(['device', 'fromStockroom', 'toStockroom']);
        $device = $transfer->device;
        $toStockroom = $transfer->toStockroom;
        $fromStockroom = $transfer->fromStockroom;

        DB::transaction(function () use ($transfer, $device, $toStockroom): void {
            $transfer->update([
                'status' => 'completed',
                'received_at' => now(),
            ]);

            if ($device && $toStockroom) {
                $device->update([
                    'stockroom_id' => $toStockroom->id,
                    'location' => $toStockroom->location,
                ]);
            }
        });

        if ($fromStockroom && $fromStockroom->isLowStock()) {
            $available = $fromStockroom->availableDevicesCount();
            LowStockDetected::dispatch($fromStockroom, $available, $fromStockroom->min_stock_threshold);

            AuditLogService::record(
                category: 'stockroom',
                action: 'stockroom.low_stock',
                summary: "Low stock threshold breached in {$fromStockroom->name} ({$available}/{$fromStockroom->min_stock_threshold} available)",
                subject: $fromStockroom,
                subjectLabel: "{$fromStockroom->code} ({$fromStockroom->name})",
                metadata: [
                    'available_count' => $available,
                    'min_stock_threshold' => $fromStockroom->min_stock_threshold,
                ],
                request: $request,
            );
        }

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.transfer_completed',
            summary: "Completed transfer of {$device?->asset_tag} into {$toStockroom?->name}",
            subject: $transfer,
            subjectLabel: $device?->asset_tag,
            metadata: [
                'device_id' => $device?->id,
                'from_stockroom_id' => $fromStockroom?->id,
                'to_stockroom_id' => $toStockroom?->id,
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "Transfer completed: {$device?->asset_tag} received at {$toStockroom?->name}.");
    }

    public function scanAudit(Request $request): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'identifier' => ['required', 'string', 'max:120'],
            'stockroom_id' => ['required', 'integer', 'exists:stockrooms,id'],
            'reconcile' => ['nullable', 'boolean'],
        ]);

        $identifier = trim($validated['identifier']);
        $stockroom = Stockroom::findOrFail($validated['stockroom_id']);
        $reconcile = array_key_exists('reconcile', $validated) ? (bool) $validated['reconcile'] : true;

        $device = Device::query()
            ->where('barcode', $identifier)
            ->orWhere('asset_tag', $identifier)
            ->orWhere('serial_number', $identifier)
            ->first();

        if (! $device) {
            $message = "No asset matched barcode, asset tag, or serial '{$identifier}'.";
            if ($request->wantsJson()) {
                return response()->json(['message' => $message], 404);
            }

            return redirect()->back()->with('error', $message);
        }

        $expectedStockroomId = $device->stockroom_id;
        $locationMismatch = $expectedStockroomId !== null && (int) $expectedStockroomId !== (int) $stockroom->id;

        $updates = ['last_audited_at' => now()];
        if ($reconcile) {
            $updates['stockroom_id'] = $stockroom->id;
            $updates['location'] = $stockroom->location;
        }

        $device->update($updates);

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.physical_audit_scan',
            summary: $locationMismatch
                ? "Scanned {$device->asset_tag} in {$stockroom->name} (mismatch from stockroom #{$expectedStockroomId})"
                : "Verified {$device->asset_tag} during physical audit at {$stockroom->name}",
            subject: $device,
            subjectLabel: $device->asset_tag,
            metadata: [
                'identifier' => $identifier,
                'expected_stockroom_id' => $expectedStockroomId,
                'actual_stockroom_id' => $stockroom->id,
                'location_mismatch' => $locationMismatch,
                'reconciled' => $reconcile,
            ],
            request: $request,
        );

        $fresh = $device->fresh('stockroom:id,name,code');

        if ($request->wantsJson()) {
            return response()->json([
                'device' => $fresh,
                'location_mismatch' => $locationMismatch,
                'reconciled' => $reconcile,
            ]);
        }

        $msg = $locationMismatch
            ? "Scanned {$device->asset_tag}: location mismatch detected and ".($reconcile ? "reconciled to {$stockroom->name}." : 'flagged.')
            : "Scanned {$device->asset_tag}: verified at {$stockroom->name}.";

        return redirect()->back()->with('success', $msg);
    }
}
