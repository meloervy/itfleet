<?php

namespace App\Services\FleetAssistant;

use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Contract;
use App\Models\Device;
use App\Models\Employee;
use App\Models\MaintenanceLog;
use App\Models\PurchaseOrder;
use App\Models\SoftwareLicense;
use App\Models\Stockroom;
use App\Models\StockroomTransfer;
use App\Models\User;
use App\Models\Vendor;
use App\Services\ItamTrackingService;
use App\Services\MatchingService;
use Illuminate\Support\Facades\File;
use Throwable;

class FleetIndexService
{
    public function __construct(
        protected MatchingService $matchingService,
        protected ItamTrackingService $trackingService,
    ) {}

    /**
     * Resolve the JSON index file path (isolated in testing to protect dev index files).
     */
    public function indexPath(): string
    {
        if (app()->runningUnitTests()) {
            return storage_path('framework/testing/fleet-index.json');
        }

        return storage_path('app/fleet-assistant/fleet-index.json');
    }

    /**
     * Compute a lightweight fingerprint over all indexed ITAM tables so stale JSON files auto-refresh.
     */
    public function buildFingerprint(): string
    {
        $parts = [];

        $updatedModels = [
            Device::class,
            Employee::class,
            Assignment::class,
            SoftwareLicense::class,
            MaintenanceLog::class,
            Stockroom::class,
            StockroomTransfer::class,
            Contract::class,
            PurchaseOrder::class,
            Vendor::class,
        ];

        foreach ($updatedModels as $modelClass) {
            $stats = $modelClass::query()
                ->selectRaw('COUNT(*) as total_count, MAX(id) as max_id, MAX(updated_at) as last_updated')
                ->first();
            $parts[] = class_basename($modelClass).':'.($stats?->total_count ?? 0).':'.($stats?->max_id ?? 0).':'.($stats?->last_updated ?? '0');
        }

        $auditStats = AuditLog::query()
            ->selectRaw('COUNT(*) as total_count, MAX(id) as max_id')
            ->first();
        $parts[] = 'AuditLog:'.($auditStats?->total_count ?? 0).':'.($auditStats?->max_id ?? 0);
        $parts[] = 'AvailDevices:'.Device::where('status', 'available')->count();

        return md5(implode('|', $parts));
    }

    /**
     * Load the indexed Fleet JSON from disk, rebuilding atomically if missing or out-of-date.
     *
     * @return array<string, mixed>
     */
    public function getMasterIndex(bool $forceRefresh = false): array
    {
        $path = $this->indexPath();
        $liveFingerprint = $this->buildFingerprint();

        if (! $forceRefresh && File::exists($path)) {
            $raw = File::get($path);
            $decoded = json_decode($raw, true);
            if (is_array($decoded) && ($decoded['fingerprint'] ?? null) === $liveFingerprint) {
                return $decoded;
            }
        }

        $index = $this->compileMasterIndex($liveFingerprint);
        $this->writeIndexFileAtomically($path, $index);

        return $index;
    }

    /**
     * Project the master JSON index cleanly for the active user's RBAC role without mutating disk state.
     *
     * @return array<string, mixed>
     */
    public function getIndexForUser(?User $user, bool $forceRefresh = false): array
    {
        $index = $this->getMasterIndex($forceRefresh);

        $canViewFinancials = $user?->canViewFinancials() ?? false;
        $canViewAuditLogs = $user?->canViewAuditLogs() ?? false;

        if ($canViewFinancials && $canViewAuditLogs) {
            return $index;
        }

        if (! $canViewFinancials) {
            if (isset($index['summary']) && is_array($index['summary'])) {
                unset($index['summary']['financials']);
            }

            if (isset($index['devices']) && is_array($index['devices'])) {
                $index['devices'] = array_map(static function (array $device): array {
                    unset($device['financials']);

                    return $device;
                }, $index['devices']);
            }

            if (isset($index['software_licenses']) && is_array($index['software_licenses'])) {
                $index['software_licenses'] = array_map(static function (array $license): array {
                    unset($license['cost_per_seat_php'], $license['annualized_cost_php']);

                    return $license;
                }, $index['software_licenses']);
            }

            if (isset($index['maintenance_logs']) && is_array($index['maintenance_logs'])) {
                $index['maintenance_logs'] = array_map(static function (array $log): array {
                    unset($log['cost_php']);

                    return $log;
                }, $index['maintenance_logs']);
            }

            if (isset($index['purchase_orders']) && is_array($index['purchase_orders'])) {
                $index['purchase_orders'] = array_map(static function (array $po): array {
                    unset($po['total_amount_php']);

                    return $po;
                }, $index['purchase_orders']);
            }

            if (isset($index['contracts']) && is_array($index['contracts'])) {
                $index['contracts'] = array_map(static function (array $contract): array {
                    unset($contract['annual_value_php']);

                    return $contract;
                }, $index['contracts']);
            }
        }

        if (! $canViewAuditLogs) {
            $index['recent_audit_logs'] = [];
        }

        $roleLabel = $user?->role?->title() ?? 'Restricted';
        $index['rbac_notice'] = "Financial figures and audit logs are redacted for {$roleLabel} role.";

        return $index;
    }

    /**
     * Inspect metadata about the generated JSON index file without mutating database state.
     *
     * @return array{path: string, exists: bool, generated_at: ?string, fingerprint: ?string, size_kb: float, devices_indexed: int}
     */
    public function getIndexStats(): array
    {
        $path = $this->indexPath();
        $relativePath = str_replace(base_path().DIRECTORY_SEPARATOR, '', $path);

        if (! File::exists($path)) {
            return [
                'path' => $relativePath,
                'exists' => false,
                'generated_at' => null,
                'fingerprint' => null,
                'size_kb' => 0.0,
                'devices_indexed' => 0,
            ];
        }

        $decoded = json_decode((string) File::get($path), true);
        $sizeBytes = File::size($path);

        return [
            'path' => $relativePath,
            'exists' => true,
            'generated_at' => is_array($decoded) ? ($decoded['generated_at'] ?? null) : null,
            'fingerprint' => is_array($decoded) ? ($decoded['fingerprint'] ?? null) : null,
            'size_kb' => round($sizeBytes / 1024, 1),
            'devices_indexed' => is_array($decoded) ? (int) ($decoded['summary']['devices']['total'] ?? count($decoded['devices'] ?? [])) : 0,
        ];
    }

    /**
     * Compile the complete relational ITAM JSON index from live database tables.
     *
     * @return array<string, mixed>
     */
    protected function compileMasterIndex(string $fingerprint): array
    {
        $devices = Device::with(['activeAssignment.employee.roleProfile', 'stockroom'])
            ->orderBy('asset_tag')
            ->limit(250)
            ->get();

        $employees = Employee::with([
            'roleProfile',
            'activeAssignment.device',
            'activeAssignments.device',
            'activeLicenseAssignments.license',
        ])
            ->orderBy('name')
            ->limit(150)
            ->get();

        $stockrooms = Stockroom::query()
            ->withCount([
                'devices',
                'devices as available_devices_count' => fn ($q) => $q
                    ->where('status', 'available')
                    ->whereNotIn('condition', ['needs_repair', 'retired']),
            ])
            ->orderBy('name')
            ->get();

        $transfers = StockroomTransfer::with(['device', 'fromStockroom', 'toStockroom'])
            ->orderByDesc('shipped_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $licenses = SoftwareLicense::withCount('activeAssignments')
            ->with(['activeAssignments.employee'])
            ->orderBy('name')
            ->limit(50)
            ->get();

        $maintenanceLogs = MaintenanceLog::with('device')
            ->orderByDesc('started_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $vendors = Vendor::withCount('purchaseOrders')
            ->orderBy('name')
            ->limit(50)
            ->get();

        $purchaseOrders = PurchaseOrder::with(['vendor', 'items'])
            ->orderByDesc('order_date')
            ->orderByDesc('id')
            ->limit(40)
            ->get();

        $contracts = Contract::with(['vendor', 'owner'])
            ->orderBy('end_date')
            ->orderBy('id')
            ->limit(40)
            ->get();

        $auditLogs = AuditLog::query()
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(30)
            ->get();

        $mismatches = $this->matchingService->detectMismatches();
        $financialSummary = $this->trackingService->getFinancialSummary();
        $licenseSummary = $this->trackingService->getSoftwareLicenseSummary();
        $maintSummary = $this->trackingService->getMaintenanceSummary();

        $statusCounts = Device::query()
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status')
            ->all();

        $categoryCounts = Device::query()
            ->selectRaw('device_type, COUNT(*) as total')
            ->groupBy('device_type')
            ->pluck('total', 'device_type')
            ->all();

        $lowStockCount = 0;
        $stockroomRows = $stockrooms->map(function (Stockroom $s) use (&$lowStockCount): array {
            $available = (int) ($s->available_devices_count ?? 0);
            $threshold = (int) $s->min_stock_threshold;
            $isLow = (bool) $s->is_active && $available < $threshold;
            if ($isLow) {
                $lowStockCount++;
            }

            return [
                'id' => $s->id,
                'code' => $s->code,
                'name' => $s->name,
                'location' => $s->location,
                'region' => $s->region,
                'manager' => $s->manager_name,
                'available_devices' => $available,
                'total_devices' => (int) ($s->devices_count ?? 0),
                'min_stock_threshold' => $threshold,
                'is_low_stock' => $isLow,
                'url' => '/stockrooms',
            ];
        })->values()->all();

        $underProvisioned = count(array_filter($mismatches, static fn (array $m): bool => ($m['classification'] ?? '') === 'under-provisioned'));
        $overProvisioned = count(array_filter($mismatches, static fn (array $m): bool => ($m['classification'] ?? '') === 'over-provisioned'));
        $openPoCount = PurchaseOrder::whereNotIn('status', ['received', 'cancelled'])->count();
        $expiringWarrantiesCount = $devices->filter(fn (Device $d): bool => $d->warranty_status === 'expiring_soon')->count();

        return [
            'schema_version' => 'itfleet.index.v1',
            'generated_at' => now()->toIso8601String(),
            'fingerprint' => $fingerprint,
            'summary' => [
                'devices' => [
                    'total' => (int) array_sum($statusCounts),
                    'by_status' => [
                        'available' => (int) ($statusCounts['available'] ?? 0),
                        'assigned' => (int) ($statusCounts['assigned'] ?? 0),
                        'in_repair' => (int) ($statusCounts['in_repair'] ?? 0),
                        'retired' => (int) ($statusCounts['retired'] ?? 0),
                    ],
                    'by_category' => [
                        'laptop' => (int) ($categoryCounts['laptop'] ?? 0),
                        'desktop' => (int) ($categoryCounts['desktop'] ?? 0),
                        'monitor' => (int) ($categoryCounts['monitor'] ?? 0),
                        'mobile' => (int) ($categoryCounts['mobile'] ?? 0),
                        'peripheral' => (int) ($categoryCounts['peripheral'] ?? 0),
                    ],
                    'expiring_warranties_count' => $expiringWarrantiesCount,
                ],
                'employees' => [
                    'total' => Employee::count(),
                    'with_hardware' => Employee::has('activeAssignment')->count(),
                    'without_hardware' => Employee::doesntHave('activeAssignment')->count(),
                ],
                'stockrooms' => [
                    'total' => $stockrooms->count(),
                    'low_stock_count' => $lowStockCount,
                    'in_transit_transfers' => StockroomTransfer::where('status', 'in_transit')->count(),
                ],
                'licenses' => [
                    'total_pools' => (int) ($licenseSummary['total_licenses'] ?? $licenses->count()),
                    'total_seats' => (int) ($licenseSummary['total_seats'] ?? 0),
                    'assigned_seats' => (int) ($licenseSummary['assigned_seats'] ?? 0),
                    'expiring_soon_count' => (int) ($licenseSummary['expiring_soon_count'] ?? 0),
                ],
                'mismatches' => [
                    'total' => count($mismatches),
                    'under_provisioned' => $underProvisioned,
                    'over_provisioned' => $overProvisioned,
                ],
                'procurement_and_contracts' => [
                    'total_purchase_orders' => PurchaseOrder::count(),
                    'open_purchase_orders' => $openPoCount,
                    'total_vendors' => Vendor::count(),
                    'total_contracts' => Contract::count(),
                ],
                'maintenance' => [
                    'active_tickets' => (int) ($maintSummary['active_maintenance_count'] ?? 0),
                ],
                'financials' => [
                    'currency' => 'PHP',
                    'total_acquisition_cost_php' => round((float) ($financialSummary['total_acquisition_cost'] ?? 0), 2),
                    'current_book_value_php' => round((float) ($financialSummary['current_book_value'] ?? 0), 2),
                    'accumulated_depreciation_php' => round((float) ($financialSummary['total_depreciation'] ?? 0), 2),
                    'annual_software_spend_php' => round((float) ($licenseSummary['annual_software_spend'] ?? 0), 2),
                    'completed_maintenance_spend_php' => round((float) ($maintSummary['total_maintenance_spend'] ?? 0), 2),
                ],
            ],
            'devices' => $devices->map(function (Device $d): array {
                $emp = $d->activeAssignment?->employee;

                return [
                    'id' => $d->id,
                    'asset_tag' => $d->asset_tag,
                    'serial_number' => $d->serial_number,
                    'name' => trim("{$d->brand} {$d->model}"),
                    'device_type' => $d->device_type,
                    'status' => $d->status,
                    'condition' => $d->condition,
                    'lifecycle_stage' => $d->lifecycle_stage,
                    'location' => $d->location,
                    'stockroom' => $d->stockroom ? "{$d->stockroom->name} ({$d->stockroom->code})" : null,
                    'cpu' => $d->cpu,
                    'cpu_tier' => $d->cpu_tier,
                    'ram_gb' => (int) ($d->ram_gb ?? 0),
                    'storage_gb' => (int) ($d->storage_gb ?? 0),
                    'storage_type' => $d->storage_type,
                    'gpu' => $d->gpu,
                    'gpu_tier' => $d->gpu_tier,
                    'spec_summary' => $d->spec_summary,
                    'warranty_status' => $d->warranty_status,
                    'warranty_expiry' => $d->warranty_expiry?->toDateString(),
                    'days_until_warranty' => $d->days_until_warranty_expiry,
                    'assigned_to' => $emp ? "{$emp->name} ({$emp->department})" : null,
                    'financials' => [
                        'purchase_cost_php' => (float) ($d->purchase_cost ?? 0),
                        'current_book_value_php' => (float) $d->current_book_value,
                    ],
                    'url' => "/devices/{$d->id}",
                ];
            })->values()->all(),
            'employees' => $employees->map(function (Employee $e): array {
                $primary = $e->activeAssignment?->device;
                $secondary = $e->activeAssignments
                    ->filter(fn ($a): bool => $a->device !== null && (! $primary || $a->device->id !== $primary->id))
                    ->map(fn ($a): string => "{$a->device->asset_tag} ({$a->device->brand} {$a->device->model})")
                    ->values()
                    ->all();
                $empLicenses = $e->activeLicenseAssignments
                    ->filter(fn ($la): bool => $la->license !== null)
                    ->map(fn ($la): string => $la->license->name)
                    ->values()
                    ->all();

                return [
                    'id' => $e->id,
                    'name' => $e->name,
                    'department' => $e->department,
                    'role_profile' => $e->roleProfile?->name,
                    'primary_device' => $primary ? "{$primary->asset_tag} · {$primary->brand} {$primary->model} ({$primary->spec_summary})" : null,
                    'secondary_hardware' => $secondary,
                    'assigned_licenses' => $empLicenses,
                    'url' => '/employees?search='.urlencode($e->name),
                ];
            })->values()->all(),
            'stockrooms' => $stockroomRows,
            'transfers' => $transfers->map(fn (StockroomTransfer $t): array => [
                'id' => $t->id,
                'asset_tag' => $t->device?->asset_tag,
                'device_name' => $t->device ? trim("{$t->device->brand} {$t->device->model}") : 'Asset',
                'from' => $t->fromStockroom?->name,
                'to' => $t->toStockroom?->name,
                'status' => $t->status,
                'shipped_at' => $t->shipped_at?->toDateString(),
                'received_at' => $t->received_at?->toDateString(),
            ])->values()->all(),
            'software_licenses' => $licenses->map(function (SoftwareLicense $l): array {
                $assigned = (int) ($l->active_assignments_count ?? 0);
                $total = (int) $l->total_seats;

                return [
                    'id' => $l->id,
                    'name' => $l->name,
                    'vendor' => $l->vendor,
                    'category' => $l->category,
                    'license_type' => $l->license_type,
                    'total_seats' => $total,
                    'assigned_seats' => $assigned,
                    'available_seats' => max(0, $total - $assigned),
                    'utilization_pct' => $total > 0 ? round(($assigned / $total) * 100, 1) : 0.0,
                    'status' => $l->status,
                    'renewal_date' => $l->renewal_date?->toDateString(),
                    'renewal_status' => $l->renewal_status,
                    'days_until_renewal' => $l->days_until_renewal,
                    'cost_per_seat_php' => (float) $l->cost_per_seat,
                    'annualized_cost_php' => (float) $l->annualized_cost,
                    'url' => '/licenses?search='.urlencode($l->name),
                ];
            })->values()->all(),
            'maintenance_logs' => $maintenanceLogs->map(fn (MaintenanceLog $m): array => [
                'id' => $m->id,
                'device_id' => $m->device_id,
                'asset_tag' => $m->device?->asset_tag,
                'device_name' => $m->device ? trim("{$m->device->brand} {$m->device->model}") : 'Asset',
                'type' => $m->type,
                'title' => $m->title,
                'status' => $m->status,
                'performed_by' => $m->performed_by,
                'started_at' => $m->started_at?->toDateString(),
                'completed_at' => $m->completed_at?->toDateString(),
                'cost_php' => (float) ($m->cost ?? 0),
                'url' => $m->device_id ? "/devices/{$m->device_id}" : '/maintenance',
            ])->values()->all(),
            'mismatches' => array_map(static function (array $m): array {
                $dev = $m['device'];
                $emp = $m['employee'];
                $role = $m['role_profile'];

                return [
                    'employee' => $emp->name,
                    'department' => $emp->department,
                    'role_profile' => $role->name,
                    'device_id' => $dev->id,
                    'asset_tag' => $dev->asset_tag,
                    'device_name' => trim("{$dev->brand} {$dev->model}"),
                    'specs' => $dev->spec_summary,
                    'classification' => $m['classification'],
                    'match_score_pct' => (int) round(((float) $m['score']) * 100),
                    'rationale' => $m['rationale'],
                    'url' => "/devices/{$dev->id}",
                ];
            }, array_slice($mismatches, 0, 30)),
            'vendors' => $vendors->map(fn (Vendor $v): array => [
                'id' => $v->id,
                'name' => $v->name,
                'code' => $v->code,
                'category' => $v->category,
                'status' => $v->status,
                'contract_sla' => $v->contract_sla,
                'payment_terms' => $v->payment_terms,
                'purchase_orders_count' => (int) ($v->purchase_orders_count ?? 0),
                'url' => '/procurement',
            ])->values()->all(),
            'purchase_orders' => $purchaseOrders->map(fn (PurchaseOrder $po): array => [
                'id' => $po->id,
                'po_number' => $po->po_number,
                'title' => $po->title,
                'vendor' => $po->vendor?->name,
                'department' => $po->department,
                'status' => $po->status,
                'order_date' => $po->order_date?->toDateString(),
                'expected_delivery' => $po->expected_delivery_date?->toDateString(),
                'items_ordered' => (int) $po->items->sum('quantity'),
                'items_received' => (int) $po->items->sum('received_quantity'),
                'total_amount_php' => (float) ($po->total_amount ?? 0),
                'url' => '/procurement',
            ])->values()->all(),
            'contracts' => $contracts->map(fn (Contract $c): array => [
                'id' => $c->id,
                'contract_number' => $c->contract_number,
                'title' => $c->title,
                'vendor' => $c->vendor?->name,
                'contract_type' => $c->contract_type,
                'status' => $c->status,
                'end_date' => $c->end_date?->toDateString(),
                'days_until_expiry' => $c->days_until_expiry,
                'auto_renew' => (bool) $c->auto_renew,
                'is_within_notice_window' => (bool) $c->is_within_notice_window,
                'annual_value_php' => (float) ($c->annual_value ?? 0),
                'url' => '/contracts',
            ])->values()->all(),
            'recent_audit_logs' => $auditLogs->map(fn (AuditLog $a): array => [
                'id' => $a->id,
                'category' => $a->category,
                'action' => $a->action,
                'actor' => $a->actor_name,
                'subject' => $a->subject_label,
                'summary' => $a->summary,
                'created_at' => $a->created_at?->toIso8601String(),
                'url' => '/audit-logs',
            ])->values()->all(),
        ];
    }

    /**
     * Atomically persist pretty-printed Fleet JSON index to disk.
     *
     * @param  array<string, mixed>  $index
     */
    protected function writeIndexFileAtomically(string $path, array $index): void
    {
        try {
            $dir = dirname($path);
            File::ensureDirectoryExists($dir);

            $encoded = json_encode($index, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if (! is_string($encoded)) {
                return;
            }

            $tmpPath = $path.'.tmp.'.getmypid();
            File::put($tmpPath, $encoded);
            @rename($tmpPath, $path);
        } catch (Throwable) {
            // Silently ignore write failures on read-only environments; index stays available in-memory
        }
    }
}
