<?php

namespace App\Http\Controllers;

use App\Events\LowStockDetected;
use App\Models\Device;
use App\Models\Stockroom;
use App\Models\StockroomAudit;
use App\Models\StockroomAuditItem;
use App\Models\StockroomTransfer;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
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

        $recentAudits = StockroomAudit::query()
            ->with([
                'stockroom:id,name,code,location',
                'conductor:id,name',
                'items.device:id,asset_tag,brand,model,serial_number,status',
            ])
            ->orderByDesc('started_at')
            ->limit(10)
            ->get();

        return Inertia::render('Stockrooms/Index', [
            'stockrooms' => $stockrooms,
            'recent_transfers' => $recentTransfers,
            'recent_audits' => $recentAudits,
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

        $toStockroom = Stockroom::findOrFail($validated['to_stockroom_id']);
        $device = null;
        $transfer = null;
        $transferError = null;

        DB::transaction(function () use ($validated, $toStockroom, $request, &$device, &$transfer, &$transferError): void {
            $device = Device::with('stockroom')->whereKey($validated['device_id'])->lockForUpdate()->firstOrFail();

            Gate::authorize('update', $device);

            if ($device->status === 'assigned') {
                $transferError = "Cannot transfer {$device->asset_tag}: asset is currently assigned to an employee.";

                return;
            }

            if (in_array($device->status, ['retired', 'in_repair'], true)) {
                $transferError = "Cannot transfer {$device->asset_tag}: asset status is '{$device->status}'.";

                return;
            }

            if ($device->stockroom_id !== null && (int) $device->stockroom_id === (int) $toStockroom->id) {
                $transferError = "Device {$device->asset_tag} is already in {$toStockroom->name}.";

                return;
            }

            if ($device->stockroomTransfers()->where('status', 'in_transit')->exists()) {
                $transferError = "Device {$device->asset_tag} already has a transfer in transit.";

                return;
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
        });

        if ($transferError !== null || ! $transfer || ! $device) {
            return redirect()->back()->with('error', $transferError ?? 'Unable to initiate stockroom transfer.');
        }

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.transfer_initiated',
            summary: "Initiated transfer of {$device->asset_tag} to {$toStockroom->name} ({$toStockroom->code})",
            subject: $transfer,
            subjectLabel: $device->asset_tag,
            metadata: [
                'device_id' => $device->id,
                'from_stockroom_id' => $transfer->from_stockroom_id,
                'to_stockroom_id' => $toStockroom->id,
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "Transfer initiated for {$device->asset_tag} to {$toStockroom->name}.");
    }

    public function completeTransfer(Request $request, StockroomTransfer $transfer): RedirectResponse
    {
        $device = null;
        $toStockroom = null;
        $fromStockroom = null;
        $completeError = null;
        $lockedTransfer = null;

        DB::transaction(function () use ($transfer, &$lockedTransfer, &$device, &$toStockroom, &$fromStockroom, &$completeError): void {
            $lockedTransfer = StockroomTransfer::whereKey($transfer->id)->lockForUpdate()->firstOrFail();

            if ($lockedTransfer->status !== 'in_transit') {
                $completeError = 'Only in-transit transfers can be completed.';

                return;
            }

            $device = Device::with('stockroom')->whereKey($lockedTransfer->device_id)->lockForUpdate()->first();
            $toStockroom = Stockroom::find($lockedTransfer->to_stockroom_id);
            $fromStockroom = $lockedTransfer->from_stockroom_id
                ? Stockroom::find($lockedTransfer->from_stockroom_id)
                : null;

            if ($device && $device->status === 'assigned') {
                $completeError = "Cannot complete transfer: {$device->asset_tag} is currently assigned to an employee.";

                return;
            }

            $lockedTransfer->update([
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

        if ($completeError !== null || ! $lockedTransfer) {
            return redirect()->back()->with('error', $completeError ?? 'Unable to complete stockroom transfer.');
        }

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
            subject: $lockedTransfer,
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
        $custodyMismatch = $device->status === 'assigned';
        $locationMismatch = $expectedStockroomId !== null && (int) $expectedStockroomId !== (int) $stockroom->id;
        $didReconcile = $reconcile && ! $custodyMismatch;

        $updates = ['last_audited_at' => now()];
        if ($didReconcile) {
            $updates['stockroom_id'] = $stockroom->id;
            $updates['location'] = $stockroom->location;
        }

        $device->update($updates);

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.physical_audit_scan',
            summary: $custodyMismatch
                ? "Scanned assigned asset {$device->asset_tag} in {$stockroom->name} (custody mismatch flagged; location preserved)"
                : ($locationMismatch
                    ? "Scanned {$device->asset_tag} in {$stockroom->name} (mismatch from stockroom #{$expectedStockroomId})"
                    : "Verified {$device->asset_tag} during physical audit at {$stockroom->name}"),
            subject: $device,
            subjectLabel: $device->asset_tag,
            metadata: [
                'identifier' => $identifier,
                'expected_stockroom_id' => $expectedStockroomId,
                'actual_stockroom_id' => $stockroom->id,
                'custody_mismatch' => $custodyMismatch,
                'location_mismatch' => $locationMismatch,
                'reconciled' => $didReconcile,
            ],
            request: $request,
        );

        $fresh = $device->fresh('stockroom:id,name,code');

        if ($request->wantsJson()) {
            return response()->json([
                'device' => $fresh,
                'custody_mismatch' => $custodyMismatch,
                'location_mismatch' => $locationMismatch,
                'reconciled' => $didReconcile,
            ]);
        }

        $msg = $custodyMismatch
            ? "Scanned {$device->asset_tag}: custody mismatch! Device is assigned to an employee—location was not overwritten."
            : ($locationMismatch
                ? "Scanned {$device->asset_tag}: location mismatch detected and ".($didReconcile ? "reconciled to {$stockroom->name}." : 'flagged.')
                : "Scanned {$device->asset_tag}: verified at {$stockroom->name}.");

        return redirect()->back()->with($custodyMismatch ? 'error' : 'success', $msg);
    }

    public function startAudit(Request $request, Stockroom $stockroom): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $expectedCount = Device::query()
            ->where('stockroom_id', $stockroom->id)
            ->whereNotIn('status', ['retired', 'assigned'])
            ->count();

        $audit = StockroomAudit::create([
            'audit_code' => $this->generateAuditCode(),
            'stockroom_id' => $stockroom->id,
            'conducted_by_user_id' => $request->user()?->id,
            'status' => 'in_progress',
            'expected_count' => $expectedCount,
            'notes' => $validated['notes'] ?? null,
            'started_at' => now(),
        ]);

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.audit_started',
            summary: "Started physical audit {$audit->audit_code} at {$stockroom->name} ({$expectedCount} expected)",
            subject: $audit,
            subjectLabel: $audit->audit_code,
            metadata: ['stockroom_id' => $stockroom->id, 'expected_count' => $expectedCount],
            request: $request,
        );

        if ($request->wantsJson()) {
            return response()->json(['data' => $audit->fresh(['stockroom:id,name,code', 'items'])], 201);
        }

        return redirect()->back()->with('success', "Started audit campaign {$audit->audit_code} for {$stockroom->name} ({$expectedCount} expected units).");
    }

    public function scanAuditItem(Request $request, StockroomAudit $audit): JsonResponse|RedirectResponse
    {
        if ($audit->status !== 'in_progress') {
            $message = "Audit {$audit->audit_code} is no longer in progress.";
            if ($request->wantsJson()) {
                return response()->json(['message' => $message], 409);
            }

            return redirect()->back()->with('error', $message);
        }

        $validated = $request->validate([
            'identifier' => ['required', 'string', 'max:120'],
            'reconcile' => ['nullable', 'boolean'],
        ]);

        $identifier = trim($validated['identifier']);
        $shouldReconcile = (bool) ($validated['reconcile'] ?? false);
        $audit->loadMissing('stockroom');

        $device = Device::query()
            ->where('barcode', $identifier)
            ->orWhere('asset_tag', $identifier)
            ->orWhere('serial_number', $identifier)
            ->first();

        $item = DB::transaction(function () use ($audit, $device, $identifier, $shouldReconcile): StockroomAuditItem {
            $lockedAudit = StockroomAudit::whereKey($audit->id)->lockForUpdate()->firstOrFail();

            if (! $device) {
                return StockroomAuditItem::create([
                    'stockroom_audit_id' => $lockedAudit->id,
                    'device_id' => null,
                    'scanned_identifier' => $identifier,
                    'result' => 'unknown',
                    'reconciled' => false,
                    'notes' => 'Identifier did not match any asset in inventory.',
                    'scanned_at' => now(),
                ]);
            }

            $existingItem = StockroomAuditItem::where('stockroom_audit_id', $lockedAudit->id)
                ->where('device_id', $device->id)
                ->first();

            if ($existingItem) {
                return $existingItem;
            }

            $expectedStockroomId = $device->stockroom_id;
            $reconciled = false;

            if ($device->status === 'assigned') {
                $result = 'custody_mismatch';
                $notes = 'Asset is actively assigned to a custodian; location preserved.';
            } elseif ((int) $expectedStockroomId === (int) $lockedAudit->stockroom_id) {
                $result = 'verified';
                $notes = 'Verified present in expected stockroom.';
                $device->update(['last_audited_at' => now()]);
            } else {
                $result = 'unexpected_location';
                $updates = ['last_audited_at' => now()];
                if ($shouldReconcile && $audit->stockroom) {
                    $updates['stockroom_id'] = $lockedAudit->stockroom_id;
                    $updates['location'] = $audit->stockroom->location;
                    $reconciled = true;
                    $notes = "Unexpected stockroom; reconciled to {$audit->stockroom->name}.";
                } else {
                    $notes = "Expected in stockroom #{$expectedStockroomId}, scanned at {$audit->stockroom?->name}.";
                }
                $device->update($updates);
            }

            $item = StockroomAuditItem::create([
                'stockroom_audit_id' => $lockedAudit->id,
                'device_id' => $device->id,
                'scanned_identifier' => $identifier,
                'result' => $result,
                'expected_stockroom_id' => $expectedStockroomId,
                'device_status_at_scan' => $device->status,
                'reconciled' => $reconciled,
                'notes' => $notes,
                'scanned_at' => now(),
            ]);

            $lockedAudit->update([
                'verified_count' => $lockedAudit->items()->where('result', 'verified')->count(),
                'unexpected_count' => $lockedAudit->items()->where('result', 'unexpected_location')->count(),
                'custody_mismatch_count' => $lockedAudit->items()->where('result', 'custody_mismatch')->count(),
            ]);

            return $item;
        });

        if ($request->wantsJson()) {
            return response()->json([
                'item' => $item->fresh('device:id,asset_tag,brand,model,status,stockroom_id'),
                'audit' => $audit->fresh(),
            ]);
        }

        $label = $device?->asset_tag ?? $identifier;
        $statusWord = str_replace('_', ' ', $item->result);

        return redirect()->back()->with('success', "Audit {$audit->audit_code}: {$label} recorded as {$statusWord}.");
    }

    public function completeAudit(Request $request, StockroomAudit $audit): JsonResponse|RedirectResponse
    {
        if ($audit->status !== 'in_progress') {
            $message = "Audit {$audit->audit_code} is already {$audit->status}.";
            if ($request->wantsJson()) {
                return response()->json(['message' => $message], 409);
            }

            return redirect()->back()->with('error', $message);
        }

        $completedAudit = DB::transaction(function () use ($audit): StockroomAudit {
            $lockedAudit = StockroomAudit::whereKey($audit->id)->lockForUpdate()->firstOrFail();

            $scannedDeviceIds = $lockedAudit->items()
                ->whereNotNull('device_id')
                ->pluck('device_id')
                ->all();

            $missingDevices = Device::query()
                ->where('stockroom_id', $lockedAudit->stockroom_id)
                ->whereNotIn('status', ['retired', 'assigned'])
                ->when($scannedDeviceIds !== [], fn ($q) => $q->whereNotIn('id', $scannedDeviceIds))
                ->get();

            foreach ($missingDevices as $missingDevice) {
                StockroomAuditItem::create([
                    'stockroom_audit_id' => $lockedAudit->id,
                    'device_id' => $missingDevice->id,
                    'scanned_identifier' => $missingDevice->asset_tag,
                    'result' => 'missing',
                    'expected_stockroom_id' => $lockedAudit->stockroom_id,
                    'device_status_at_scan' => $missingDevice->status,
                    'reconciled' => false,
                    'notes' => 'Expected in stockroom but not scanned before audit close.',
                    'scanned_at' => now(),
                ]);
            }

            $lockedAudit->update([
                'status' => 'completed',
                'verified_count' => $lockedAudit->items()->where('result', 'verified')->count(),
                'missing_count' => $lockedAudit->items()->where('result', 'missing')->count(),
                'unexpected_count' => $lockedAudit->items()->where('result', 'unexpected_location')->count(),
                'custody_mismatch_count' => $lockedAudit->items()->where('result', 'custody_mismatch')->count(),
                'completed_at' => now(),
            ]);

            return $lockedAudit->fresh(['stockroom:id,name,code', 'items.device:id,asset_tag,brand,model,status']);
        });

        AuditLogService::record(
            category: 'stockroom',
            action: 'stockroom.audit_completed',
            summary: "Completed audit {$completedAudit->audit_code}: {$completedAudit->verified_count} verified, {$completedAudit->missing_count} missing, {$completedAudit->unexpected_count} unexpected, {$completedAudit->custody_mismatch_count} custody mismatch",
            subject: $completedAudit,
            subjectLabel: $completedAudit->audit_code,
            metadata: [
                'verified_count' => $completedAudit->verified_count,
                'missing_count' => $completedAudit->missing_count,
                'unexpected_count' => $completedAudit->unexpected_count,
                'custody_mismatch_count' => $completedAudit->custody_mismatch_count,
            ],
            request: $request,
        );

        if ($request->wantsJson()) {
            return response()->json(['data' => $completedAudit]);
        }

        return redirect()->back()->with(
            'success',
            "Audit {$completedAudit->audit_code} closed: {$completedAudit->verified_count} verified, {$completedAudit->missing_count} missing, {$completedAudit->unexpected_count} unexpected, {$completedAudit->custody_mismatch_count} custody mismatch."
        );
    }

    private function generateAuditCode(): string
    {
        $prefix = 'AUD-'.now()->format('Ymd').'-';
        $seq = StockroomAudit::where('audit_code', 'like', "{$prefix}%")->count() + 1;

        do {
            $candidate = $prefix.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
            $seq++;
        } while (StockroomAudit::where('audit_code', $candidate)->exists());

        return $candidate;
    }
}
