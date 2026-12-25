<?php

namespace Tests\Feature;

use App\Jobs\DeliverWebhookJob;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Consumable;
use App\Models\ConsumableTransaction;
use App\Models\Device;
use App\Models\Employee;
use App\Models\MaintenanceLog;
use App\Models\RoleProfile;
use App\Models\SoftwareLicense;
use App\Models\SoftwareLicenseAssignment;
use App\Models\Stockroom;
use App\Models\StockroomTransfer;
use App\Models\User;
use App\Models\WebhookSubscription;
use App\Services\DemoPresetService;
use App\Services\Discovery\AssetDiscoveryService;
use App\Services\Financial\DepreciationService;
use App\Services\ItamTrackingService;
use App\Services\Matching\BridgeSwapEngine;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PhaseBConcurrencyAndIntegrityTest extends TestCase
{
    use RefreshDatabase;

    private function createDevice(array $overrides = []): Device
    {
        return Device::create(array_merge([
            'asset_tag' => 'PHB-'.fake()->unique()->numberBetween(1000, 9999),
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5450',
            'cpu' => 'Intel Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'purchase_cost' => 100000.00,
            'purchase_date' => now()->subYears(2)->toDateString(),
            'depreciation_rate_percent' => 20.0,
            'depreciation_method' => 'straight_line',
            'useful_life_years' => 5,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'deployment',
            'location' => 'Manila HQ',
        ], $overrides));
    }

    public function test_sqlite_transaction_mode_is_immediate_and_demo_preset_clears_consumables_and_preserves_audit_triggers(): void
    {
        $this->assertSame('IMMEDIATE', config('database.connections.sqlite.transaction_mode'));

        $consumable = Consumable::create([
            'sku' => 'CON-LEAK-01',
            'name' => 'Test Charger',
            'category' => 'charger',
            'qty_on_hand' => 5,
            'min_threshold' => 2,
        ]);

        ConsumableTransaction::create([
            'consumable_id' => $consumable->id,
            'type' => 'restock',
            'quantity_delta' => 5,
            'qty_after' => 5,
            'notes' => 'Seeded before reset',
        ]);

        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);

        $this->assertSame(0, Consumable::count());
        $this->assertSame(0, ConsumableTransaction::count());

        $log = AuditLog::create([
            'actor_name' => 'System',
            'actor_role' => 'system',
            'category' => 'system',
            'action' => 'test.trigger_check',
            'summary' => 'Verify trigger restored after preset reset',
            'created_at' => now(),
        ]);

        $this->expectException(QueryException::class);
        DB::table('audit_logs')->where('id', $log->id)->delete();
    }

    public function test_database_enforces_partial_unique_indexes_and_audit_log_immutability_triggers(): void
    {
        $admin = User::factory()->admin()->create();
        $device = $this->createDevice(['barcode' => 'BC-UNIQ-100']);
        $emp1 = Employee::create(['name' => 'Emp One', 'department' => 'IT']);
        $emp2 = Employee::create(['name' => 'Emp Two', 'department' => 'IT']);

        // 1. Duplicate active assignment on same device blocked by partial unique index
        Assignment::create([
            'device_id' => $device->id,
            'employee_id' => $emp1->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual',
        ]);

        $dupAssignmentBlocked = false;
        try {
            DB::table('assignments')->insert([
                'device_id' => $device->id,
                'employee_id' => $emp2->id,
                'assigned_at' => now(),
                'unassigned_at' => null,
                'assignment_source' => 'manual',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException) {
            $dupAssignmentBlocked = true;
        }
        $this->assertTrue($dupAssignmentBlocked);

        // 2. Duplicate active software license seat blocked by partial unique index
        $license = SoftwareLicense::create([
            'name' => 'Unique Seat Suite',
            'vendor' => 'Acme',
            'category' => 'productivity',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 5,
            'cost_per_seat' => 1000,
            'status' => 'active',
        ]);

        SoftwareLicenseAssignment::create([
            'software_license_id' => $license->id,
            'employee_id' => $emp1->id,
            'assigned_at' => now(),
        ]);

        $dupSeatBlocked = false;
        try {
            DB::table('software_license_assignments')->insert([
                'software_license_id' => $license->id,
                'employee_id' => $emp1->id,
                'assigned_at' => now(),
                'revoked_at' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException) {
            $dupSeatBlocked = true;
        }
        $this->assertTrue($dupSeatBlocked);

        // 3. Duplicate non-null barcode rejected by validation and raw DB unique index
        $this->actingAs($admin)->post('/devices', [
            'asset_tag' => 'BC-DUP-TEST',
            'barcode' => 'BC-UNIQ-100',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude',
            'cpu' => 'Core i5',
            'cpu_tier' => 'mid',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'available',
        ])->assertSessionHasErrors('barcode');

        $dupBarcodeBlocked = false;
        try {
            DB::table('devices')->insert([
                'asset_tag' => 'RAW-DUP-BC',
                'barcode' => 'BC-UNIQ-100',
                'device_type' => 'monitor',
                'brand' => 'Dell',
                'model' => 'U2723QE',
                'year_acquired' => 2025,
                'condition' => 'good',
                'status' => 'available',
                'lifecycle_stage' => 'acquisition',
            ]);
        } catch (QueryException) {
            $dupBarcodeBlocked = true;
        }
        $this->assertTrue($dupBarcodeBlocked);

        // 4. Raw DB UPDATE and DELETE on audit_logs blocked by SQLite triggers
        $audit = AuditLog::firstOrFail();

        $updateBlocked = false;
        try {
            DB::table('audit_logs')->where('id', $audit->id)->update(['summary' => 'Tampered']);
        } catch (QueryException) {
            $updateBlocked = true;
        }
        $this->assertTrue($updateBlocked);

        $deleteBlocked = false;
        try {
            DB::table('audit_logs')->where('id', $audit->id)->delete();
        } catch (QueryException) {
            $deleteBlocked = true;
        }
        $this->assertTrue($deleteBlocked);
    }

    public function test_lifecycle_guards_block_retirement_resurrection_enforce_inv_life_01_and_handle_multiple_open_maintenance_logs(): void
    {
        Queue::fake();
        $admin = User::factory()->admin()->create();

        WebhookSubscription::create([
            'name' => 'Lifecycle Hook',
            'url' => 'https://lifecycle.example.test/webhook',
            'secret' => 'lifecycle-secret-key-1234',
            'events' => ['asset.state_changed'],
            'is_active' => true,
        ]);

        $device = $this->createDevice(['asset_tag' => 'LAP-LIFE-01']);

        // Web retire without sanitization_certificate or loss_incident_id fails INV-LIFE-01
        $this->actingAs($admin)
            ->post("/devices/{$device->id}/retire", ['reason' => 'end_of_life'])
            ->assertSessionHasErrors('sanitization_certificate');

        $this->assertSame('deployment', $device->fresh()->lifecycle_stage);

        // Valid web retire succeeds and dispatches asset.state_changed webhook
        $this->actingAs($admin)
            ->post("/devices/{$device->id}/retire", [
                'reason' => 'end_of_life',
                'sanitization_certificate' => 'NIST-800-88-2026-99',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame('retirement', $device->fresh()->lifecycle_stage);
        $this->assertSame('retired', $device->fresh()->status);
        Queue::assertPushed(DeliverWebhookJob::class);

        // PUT /devices/{retired} cannot resurrect retired device
        $this->actingAs($admin)
            ->put("/devices/{$device->id}", [
                'asset_tag' => $device->asset_tag,
                'device_type' => $device->device_type,
                'brand' => $device->brand,
                'model' => $device->model,
                'cpu' => $device->cpu,
                'cpu_tier' => $device->cpu_tier,
                'ram_gb' => $device->ram_gb,
                'storage_type' => $device->storage_type,
                'storage_gb' => $device->storage_gb,
                'gpu_tier' => $device->gpu_tier,
                'year_acquired' => $device->year_acquired,
                'condition' => 'good',
                'status' => 'available',
                'lifecycle_stage' => 'deployment',
            ])
            ->assertSessionHasErrors('lifecycle_stage');

        $this->assertSame('retired', $device->fresh()->status);

        // POST /devices/{retired}/maintenance is blocked
        $this->actingAs($admin)
            ->post("/devices/{$device->id}/maintenance", [
                'type' => 'repair',
                'title' => 'Should Fail',
                'description' => 'Retired assets cannot enter repair.',
                'cost' => 1000,
                'started_at' => now()->toDateString(),
                'status' => 'in_progress',
            ])
            ->assertSessionHasErrors('device_id');

        // Completing 1 of 2 open maintenance logs keeps device in maintenance until both complete
        $repairDevice = $this->createDevice(['asset_tag' => 'LAP-MNT-MULTI']);
        $this->actingAs($admin)->post("/devices/{$repairDevice->id}/maintenance", [
            'type' => 'repair',
            'title' => 'Screen Replacement',
            'description' => 'First repair task',
            'cost' => 4000,
            'started_at' => now()->toDateString(),
            'status' => 'in_progress',
        ])->assertRedirect();

        $this->actingAs($admin)->post("/devices/{$repairDevice->id}/maintenance", [
            'type' => 'repair',
            'title' => 'Keyboard Replacement',
            'description' => 'Second repair task',
            'cost' => 2500,
            'started_at' => now()->toDateString(),
            'status' => 'in_progress',
        ])->assertRedirect();

        [$log1, $log2] = MaintenanceLog::where('device_id', $repairDevice->id)->orderBy('id')->get();

        $this->actingAs($admin)->put("/maintenance/{$log1->id}", [
            'cost' => 4000,
            'status' => 'completed',
            'restore_to_available' => true,
        ])->assertRedirect();

        $this->assertSame('maintenance', $repairDevice->fresh()->lifecycle_stage);
        $this->assertSame('in_repair', $repairDevice->fresh()->status);

        $this->actingAs($admin)->put("/maintenance/{$log2->id}", [
            'cost' => 2500,
            'status' => 'completed',
            'restore_to_available' => true,
        ])->assertRedirect();

        $this->assertSame('deployment', $repairDevice->fresh()->lifecycle_stage);
        $this->assertSame('available', $repairDevice->fresh()->status);
    }

    public function test_stockroom_transfer_custody_license_and_bridge_swap_integrity_guards_and_audits(): void
    {
        $admin = User::factory()->admin()->create();
        $roomA = Stockroom::create(['name' => 'Room A', 'code' => 'STK-A', 'location' => 'Manila', 'min_stock_threshold' => 1, 'is_active' => true]);
        $roomB = Stockroom::create(['name' => 'Room B', 'code' => 'STK-B', 'location' => 'Cebu', 'min_stock_threshold' => 1, 'is_active' => true]);

        $device = $this->createDevice(['stockroom_id' => $roomA->id, 'location' => 'Manila']);
        $retiredDevice = $this->createDevice(['stockroom_id' => $roomA->id, 'status' => 'retired', 'condition' => 'retired', 'lifecycle_stage' => 'retirement']);
        $activeEmp = Employee::create(['name' => 'Active Staff', 'department' => 'Engineering']);
        $offboardedEmp = Employee::create(['name' => 'Gone Staff', 'department' => 'Engineering', 'offboarded_at' => now()]);
        $anonymizedEmp = Employee::create(['name' => 'Anonymized #99', 'department' => 'Engineering', 'is_anonymized' => true, 'anonymized_at' => now()]);

        // Cannot transfer retired device
        $this->actingAs($admin)
            ->post('/stockrooms/transfer', ['device_id' => $retiredDevice->id, 'to_stockroom_id' => $roomB->id])
            ->assertSessionHas('error');

        // Initiate transfer -> duplicate transfer blocked -> checkout while in_transit blocked
        $this->actingAs($admin)
            ->post('/stockrooms/transfer', ['device_id' => $device->id, 'to_stockroom_id' => $roomB->id])
            ->assertSessionHas('success');

        $this->assertSame(1, StockroomTransfer::where('device_id', $device->id)->where('status', 'in_transit')->count());

        $this->actingAs($admin)
            ->post('/stockrooms/transfer', ['device_id' => $device->id, 'to_stockroom_id' => $roomB->id])
            ->assertSessionHas('error');

        $this->actingAs($admin)
            ->post('/custody/checkout', [
                'device_id' => $device->id,
                'employee_id' => $activeEmp->id,
                'checkout_condition' => 'good',
            ])
            ->assertSessionHas('error');

        // Complete transfer and verify checkout blocked for offboarded/anonymized employees
        $transfer = StockroomTransfer::firstOrFail();
        $this->actingAs($admin)->post("/stockrooms/transfers/{$transfer->id}/complete")->assertSessionHas('success');

        foreach ([$offboardedEmp, $anonymizedEmp] as $blockedEmp) {
            $this->actingAs($admin)
                ->post('/custody/checkout', [
                    'device_id' => $device->id,
                    'employee_id' => $blockedEmp->id,
                    'checkout_condition' => 'good',
                ])
                ->assertSessionHas('error');
        }

        // Software license: expired blocked, offboarded/anonymized blocked, active grant/revoke emit audit logs
        $expiredLicense = SoftwareLicense::create([
            'name' => 'Expired App',
            'vendor' => 'OldCorp',
            'category' => 'productivity',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 5,
            'cost_per_seat' => 500,
            'renewal_date' => now()->subDay()->toDateString(),
            'status' => 'active',
        ]);
        $this->actingAs($admin)
            ->post(route('licenses.assign', $expiredLicense->id), ['employee_id' => $activeEmp->id])
            ->assertSessionHas('error');

        $activeLicense = SoftwareLicense::create([
            'name' => 'Active App',
            'vendor' => 'GoodCorp',
            'category' => 'productivity',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 5,
            'cost_per_seat' => 500,
            'renewal_date' => now()->addMonths(6)->toDateString(),
            'status' => 'active',
        ]);
        $this->actingAs($admin)
            ->post(route('licenses.assign', $activeLicense->id), ['employee_id' => $offboardedEmp->id])
            ->assertSessionHas('error');

        $this->actingAs($admin)
            ->post(route('licenses.assign', $activeLicense->id), ['employee_id' => $activeEmp->id])
            ->assertSessionHas('success');
        $this->assertDatabaseHas('audit_logs', ['category' => 'license', 'action' => 'license.seat_assigned', 'subject_id' => $activeLicense->id]);

        $seat = SoftwareLicenseAssignment::where('software_license_id', $activeLicense->id)->firstOrFail();
        $this->actingAs($admin)
            ->post(route('licenses.revoke', $seat->id))
            ->assertSessionHas('success');
        $this->assertDatabaseHas('audit_logs', ['category' => 'license', 'action' => 'license.seat_revoked', 'subject_id' => $activeLicense->id]);

        // Recirculation matches exclude offboarded/anonymized employees
        $profile = RoleProfile::create([
            'name' => 'Engineer',
            'min_cpu_tier' => 'mid',
            'min_ram_gb' => 16,
            'min_storage_gb' => 512,
            'requires_gpu' => false,
            'portability_required' => true,
        ]);
        $activeEmp->update(['role_profile_id' => $profile->id]);
        $offboardedEmp->update(['role_profile_id' => $profile->id]);
        $anonymizedEmp->update(['role_profile_id' => $profile->id]);

        $matches = app(BridgeSwapEngine::class)->findRecirculationMatches($device);
        $matchedIds = array_column($matches, 'employee_id');
        $this->assertContains($activeEmp->id, $matchedIds);
        $this->assertNotContains($offboardedEmp->id, $matchedIds);
        $this->assertNotContains($anonymizedEmp->id, $matchedIds);
    }

    public function test_financial_summary_computes_accurate_depreciation_and_discovery_clears_stale_flag(): void
    {
        $purchaseDate = now()->subYears(2)->toDateString();

        $ddb = $this->createDevice([
            'asset_tag' => 'FIN-DDB-01',
            'purchase_cost' => 100000.00,
            'purchase_date' => $purchaseDate,
            'depreciation_method' => 'double_declining',
            'useful_life_years' => 5,
            'salvage_value' => 10000.00,
        ]);
        $syd = $this->createDevice([
            'asset_tag' => 'FIN-SYD-01',
            'purchase_cost' => 100000.00,
            'purchase_date' => $purchaseDate,
            'depreciation_method' => 'sum_of_years_digits',
            'useful_life_years' => 5,
            'salvage_value' => 10000.00,
        ]);
        $sl3yr = $this->createDevice([
            'asset_tag' => 'FIN-SL3-01',
            'purchase_cost' => 90000.00,
            'purchase_date' => now()->subYear()->toDateString(),
            'depreciation_method' => 'straight_line',
            'depreciation_rate_percent' => 20.0,
            'useful_life_years' => 3,
            'salvage_value' => null,
        ]);
        // Retired device must be excluded from active book value & acquisition total
        $this->createDevice([
            'asset_tag' => 'FIN-RET-01',
            'purchase_cost' => 500000.00,
            'status' => 'retired',
            'condition' => 'retired',
            'lifecycle_stage' => 'retirement',
        ]);
        // Null purchase_cost uses category default (monitor = 18000)
        $monitor = $this->createDevice([
            'asset_tag' => 'FIN-MON-01',
            'device_type' => 'monitor',
            'purchase_cost' => null,
            'purchase_date' => now()->toDateString(),
            'cpu' => null,
            'cpu_tier' => null,
            'ram_gb' => null,
            'storage_type' => null,
            'storage_gb' => null,
            'gpu_tier' => 'none',
        ]);

        $depService = app(DepreciationService::class);
        $this->assertEqualsWithDelta(60000.0, $depService->calculateBookValue($sl3yr), 500.0);

        $expectedTotal = 100000.0 + 100000.0 + 90000.0 + 18000.0;
        $expectedBook = round(
            $depService->calculateBookValue($ddb)
            + $depService->calculateBookValue($syd)
            + $depService->calculateBookValue($sl3yr)
            + $depService->calculateBookValue($monitor),
            2
        );

        ItamTrackingService::flushCache();
        $summary = app(ItamTrackingService::class)->getFinancialSummary();
        $this->assertEqualsWithDelta($expectedTotal, $summary['total_acquisition_cost'], 0.01);
        $this->assertEqualsWithDelta($expectedBook, $summary['current_book_value'], 0.01);
        $this->assertSame(1, $summary['stage_breakdown']['retirement']);

        // Discovery clears sticky stale flag
        $ghost = $this->createDevice([
            'serial_number' => 'SN-GHOST-CLEAR',
            'is_stale' => true,
            'flagged_stale_at' => now()->subDays(10),
            'last_seen_at' => now()->subDays(60),
        ]);

        app(AssetDiscoveryService::class)->ingest([
            'source' => 'mdm',
            'serial_number' => 'SN-GHOST-CLEAR',
        ]);

        $ghost->refresh();
        $this->assertFalse($ghost->is_stale);
        $this->assertNull($ghost->flagged_stale_at);
    }

    public function test_atomic_idempotency_returns_409_for_in_flight_and_clears_reservation_on_500(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin, ['*']);

        // Simulate in-flight reservation (status_code = 0)
        DB::table('api_idempotency_keys')->insert([
            'key' => "{$admin->id}:inflight-key-001",
            'user_id' => $admin->id,
            'method' => 'POST',
            'path' => 'api/v1/assets',
            'status_code' => 0,
            'response_body' => '',
            'created_at' => now(),
        ]);

        $this->withHeaders(['Idempotency-Key' => 'inflight-key-001'])
            ->postJson('/api/v1/assets', [
                'asset_tag' => 'IDEM-INFLIGHT',
                'device_type' => 'laptop',
                'brand' => 'Dell',
                'model' => 'Latitude',
            ])
            ->assertStatus(409);

        // Register ephemeral route to verify 500 cleans up reservation row so retry succeeds
        $attempts = 0;
        Route::middleware(['api', 'idempotent'])->post('/api/v1/_test-idempotency-500', function () use (&$attempts) {
            $attempts++;

            return $attempts === 1
                ? response()->json(['error' => 'boom'], 500)
                : response()->json(['ok' => true], 201);
        });

        $this->withHeaders(['Idempotency-Key' => 'retry-after-500'])
            ->postJson('/api/v1/_test-idempotency-500')
            ->assertStatus(500);

        $this->assertDatabaseMissing('api_idempotency_keys', ['key' => "{$admin->id}:retry-after-500"]);

        $this->withHeaders(['Idempotency-Key' => 'retry-after-500'])
            ->postJson('/api/v1/_test-idempotency-500')
            ->assertStatus(201);
    }

    public function test_regional_abac_is_enforced_across_api_custody_and_device_assign(): void
    {
        $apacManager = User::factory()->manager()->create(['region' => 'APAC']);
        $emeaStockroom = Stockroom::create([
            'name' => 'EMEA Vault',
            'code' => 'STK-EMEA-ABAC',
            'location' => 'London',
            'region' => 'EMEA',
            'min_stock_threshold' => 1,
            'is_active' => true,
        ]);

        $emeaDevice = $this->createDevice([
            'asset_tag' => 'LAP-EMEA-ABAC',
            'stockroom_id' => $emeaStockroom->id,
            'location' => 'London',
        ]);
        $emp = Employee::create(['name' => 'Staff Member', 'department' => 'Engineering']);

        // Web custody checkout and direct assign blocked for APAC manager
        $this->actingAs($apacManager)
            ->post('/custody/checkout', [
                'device_id' => $emeaDevice->id,
                'employee_id' => $emp->id,
                'checkout_condition' => 'good',
            ])
            ->assertForbidden();

        $this->actingAs($apacManager)
            ->post("/devices/{$emeaDevice->id}/assign", ['employee_id' => $emp->id])
            ->assertForbidden();

        // API v1 update & lifecycle transition blocked for APAC manager
        Sanctum::actingAs($apacManager, ['*']);

        $this->putJson("/api/v1/assets/{$emeaDevice->id}", ['location' => 'Manila'])
            ->assertForbidden();

        $this->postJson("/api/v1/assets/{$emeaDevice->id}/lifecycle", ['to_stage' => 'maintenance'])
            ->assertForbidden();
    }
}
