<?php

namespace Tests\Feature;

use App\Events\LowStockDetected;
use App\Jobs\ProcessDiscoveryBatchJob;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Device;
use App\Models\Employee;
use App\Models\Stockroom;
use App\Models\StockroomTransfer;
use App\Models\User;
use App\Services\Discovery\CatalogNormalizer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PhaseOneFoundationTest extends TestCase
{
    use RefreshDatabase;

    public function test_sqlite_concurrency_pragmas_are_configured(): void
    {
        $sqlite = config('database.connections.sqlite');

        $this->assertSame('WAL', $sqlite['journal_mode']);
        $this->assertSame('NORMAL', $sqlite['synchronous']);
        $this->assertSame(5000, $sqlite['busy_timeout']);
        $this->assertTrue((bool) $sqlite['foreign_key_constraints']);
    }

    public function test_lifecycle_state_machine_rejects_invalid_transitions_and_enforces_api_invariants(): void
    {
        $admin = User::factory()->admin()->create();
        $employee = Employee::create([
            'name' => 'Elena Santos',
            'department' => 'Engineering',
        ]);

        $device = Device::create([
            'asset_tag' => 'LAP-FSM-01',
            'device_type' => 'laptop',
            'brand' => 'Lenovo',
            'model' => 'ThinkPad T14',
            'cpu' => 'Ryzen 7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        $this->assertNotEmpty($device->asset_uuid);

        Sanctum::actingAs($admin, ['*']);

        // INV-LIFE-02: Transition to deployment requires assigned_to_employee_id or location/stockroom_id
        $this->postJson("/api/v1/assets/{$device->id}/lifecycle", [
            'to_stage' => 'deployment',
        ])->assertStatus(422);

        // Valid deployment with assigned_to_employee_id
        $this->postJson("/api/v1/assets/{$device->id}/lifecycle", [
            'to_stage' => 'deployment',
            'assigned_to_employee_id' => $employee->id,
        ])->assertOk()
            ->assertJsonPath('data.lifecycle_stage', 'deployment')
            ->assertJsonPath('data.status', 'assigned');

        // INV-LIFE-01: Transition to retirement requires sanitization_certificate or loss_incident_id
        $this->postJson("/api/v1/assets/{$device->id}/lifecycle", [
            'to_stage' => 'retirement',
        ])->assertStatus(422);

        // Valid retirement with NIST 800-88 certificate
        $this->postJson("/api/v1/assets/{$device->id}/lifecycle", [
            'to_stage' => 'retirement',
            'sanitization_certificate' => 'NIST-800-88-CERT-2026-001',
        ])->assertOk()
            ->assertJsonPath('data.lifecycle_stage', 'retirement')
            ->assertJsonPath('data.status', 'retired');

        // Terminal state: Transition out of retirement is rejected with 409 Conflict (API) & validation error (Inertia)
        $this->postJson("/api/v1/assets/{$device->id}/lifecycle", [
            'to_stage' => 'deployment',
            'location' => 'HQ',
        ])->assertStatus(409);

        $this->actingAs($admin)
            ->post("/devices/{$device->id}/lifecycle", ['to_stage' => 'deployment'])
            ->assertSessionHasErrors('to_stage');
    }

    public function test_audit_log_is_immutable_records_model_diffs_and_blocks_technician_access(): void
    {
        $admin = User::factory()->admin()->create();
        $tech = User::factory()->technician()->create();

        $this->actingAs($admin);

        $device = Device::create([
            'asset_tag' => 'LAP-AUD-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'cpu' => 'Intel Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        $device->update(['location' => 'Manila HQ - Floor 4']);

        $updateLog = AuditLog::where('category', 'asset')
            ->where('action', 'asset.updated')
            ->where('subject_id', $device->id)
            ->latest('id')
            ->first();

        $this->assertNotNull($updateLog);
        $this->assertSame('Manila HQ - Floor 4', $updateLog->metadata['after']['location'] ?? null);

        // Immutability check: updating or deleting an audit log must throw LogicException
        $updateBlocked = false;
        try {
            $updateLog->update(['summary' => 'Tampered']);
        } catch (\LogicException) {
            $updateBlocked = true;
        }
        $this->assertTrue($updateBlocked);

        $deleteBlocked = false;
        try {
            $updateLog->delete();
        } catch (\LogicException) {
            $deleteBlocked = true;
        }
        $this->assertTrue($deleteBlocked);

        // Technician must receive 403 on audit-logs index & CSV export
        $this->actingAs($tech)->get('/audit-logs')->assertForbidden();
        $this->actingAs($tech)->get('/audit-logs/export/csv')->assertForbidden();
        $this->actingAs($admin)->get('/audit-logs')->assertOk();
    }

    public function test_stockroom_crud_transfers_low_stock_event_and_barcode_scan_audit(): void
    {
        Event::fake([LowStockDetected::class]);

        $admin = User::factory()->admin()->create();
        $tech = User::factory()->technician()->create();

        $this->actingAs($admin)->post('/stockrooms', [
            'name' => 'Manila Primary Depot',
            'code' => 'STK-MNL-01',
            'location' => 'BGC Taguig',
            'region' => 'APAC',
            'min_stock_threshold' => 2,
            'is_active' => true,
        ])->assertRedirect();

        $this->actingAs($admin)->post('/stockrooms', [
            'name' => 'Cebu Branch Hub',
            'code' => 'STK-CEB-01',
            'location' => 'Cebu IT Park',
            'region' => 'APAC',
            'min_stock_threshold' => 1,
            'is_active' => true,
        ])->assertRedirect();

        $source = Stockroom::where('code', 'STK-MNL-01')->firstOrFail();
        $dest = Stockroom::where('code', 'STK-CEB-01')->firstOrFail();

        $device = Device::create([
            'asset_tag' => 'LAP-STK-01',
            'barcode' => 'BC-99887766',
            'device_type' => 'laptop',
            'brand' => 'Apple',
            'model' => 'MacBook Pro 14',
            'cpu' => 'Apple M4',
            'cpu_tier' => 'workstation',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'location' => $source->location,
            'stockroom_id' => $source->id,
            'condition' => 'excellent',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        // Transfer from Manila (threshold 2, drops to 0 available) -> Cebu
        $this->actingAs($admin)->post('/stockrooms/transfer', [
            'device_id' => $device->id,
            'to_stockroom_id' => $dest->id,
            'notes' => 'Regional rebalance',
        ])->assertRedirect();

        $transfer = StockroomTransfer::firstOrFail();
        $this->assertSame('in_transit', $transfer->status);

        $this->actingAs($admin)
            ->post("/stockrooms/transfers/{$transfer->id}/complete")
            ->assertRedirect();

        $this->assertSame('completed', $transfer->fresh()->status);
        $this->assertSame($dest->id, $device->fresh()->stockroom_id);
        $this->assertSame($dest->location, $device->fresh()->location);

        Event::assertDispatched(LowStockDetected::class, function (LowStockDetected $event) use ($source): bool {
            return $event->stockroom->id === $source->id && $event->availableCount === 0;
        });

        // Physical barcode/QR audit scan by Technician updates last_audited_at and reconciles location
        $this->actingAs($tech)->post('/stockrooms/scan-audit', [
            'identifier' => 'BC-99887766',
            'stockroom_id' => $source->id,
            'reconcile' => true,
        ])->assertRedirect();

        $scanned = $device->fresh();
        $this->assertNotNull($scanned->last_audited_at);
        $this->assertSame($source->id, $scanned->stockroom_id);
    }

    public function test_discovery_ingestion_normalizes_deduplicates_respects_precedence_and_queues_batches(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin, ['*']);

        $normalizer = app(CatalogNormalizer::class);
        $this->assertSame('Microsoft Office 2021', $normalizer->normalizeSoftwareName('MS Office ProPlus 2021'));
        $this->assertSame('HP', $normalizer->normalizeBrand('Hewlett-Packard'));

        // First ingestion via EDR
        $this->postJson('/api/v1/discovery/ingest', [
            'source' => 'edr',
            'serial_number' => 'SN-DISC-001',
            'device_type' => 'laptop',
            'brand' => 'Dell Inc.',
            'model' => 'Latitude 7440',
            'cpu' => 'Intel Core i7-1365U',
            'ram_gb' => 16,
            'location' => 'EDR Reported Office',
        ])->assertStatus(201)
            ->assertJsonPath('action', 'created')
            ->assertJsonPath('data.brand', 'Dell')
            ->assertJsonPath('data.discovery_source', 'edr');

        // Higher-precedence MDM overrides location/model for same serial_number without duplicating
        $this->postJson('/api/v1/discovery/ingest', [
            'source' => 'mdm',
            'serial_number' => 'SN-DISC-001',
            'brand' => 'Dell Technologies',
            'model' => 'Latitude 7440 vPro',
            'location' => 'MDM Authoritative HQ',
        ])->assertOk()
            ->assertJsonPath('action', 'updated')
            ->assertJsonPath('reconciled', true)
            ->assertJsonPath('data.model', 'Latitude 7440 vPro')
            ->assertJsonPath('data.location', 'MDM Authoritative HQ')
            ->assertJsonPath('data.discovery_source', 'mdm');

        // Lower-precedence EDR cannot overwrite MDM fields
        $this->postJson('/api/v1/discovery/ingest', [
            'source' => 'edr',
            'serial_number' => 'SN-DISC-001',
            'model' => 'Stale EDR Model',
            'location' => 'Stale EDR Location',
        ])->assertOk()
            ->assertJsonPath('reconciled', false)
            ->assertJsonPath('data.model', 'Latitude 7440 vPro')
            ->assertJsonPath('data.location', 'MDM Authoritative HQ');

        $this->assertSame(1, Device::where('serial_number', 'SN-DISC-001')->count());

        // Batch endpoint queues ProcessDiscoveryBatchJob
        Queue::fake();
        $this->postJson('/api/v1/discovery/batch', [
            'records' => [
                ['source' => 'agent', 'serial_number' => 'SN-BATCH-01', 'brand' => 'Lenovo Corp', 'model' => 'ThinkPad X1'],
                ['source' => 'agent', 'serial_number' => 'SN-BATCH-02', 'brand' => 'Apple Inc.', 'model' => 'MacBook Air'],
            ],
        ])->assertStatus(202)
            ->assertJsonPath('queued_count', 2);

        Queue::assertPushed(ProcessDiscoveryBatchJob::class);
    }

    public function test_sanctum_api_auth_idempotency_replay_and_rate_limit_headers(): void
    {
        $this->getJson('/api/v1/assets')->assertStatus(401);

        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin, ['*']);

        $listResponse = $this->getJson('/api/v1/assets');
        $listResponse->assertOk();
        $this->assertNotNull($listResponse->headers->get('X-RateLimit-Limit'));
        $this->assertNotNull($listResponse->headers->get('X-RateLimit-Remaining'));

        $payload = [
            'asset_tag' => 'LAP-IDEM-01',
            'device_type' => 'laptop',
            'brand' => 'HP',
            'model' => 'EliteBook 840',
            'cpu' => 'Intel Core i5',
            'cpu_tier' => 'mid',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
        ];

        $first = $this->withHeaders(['Idempotency-Key' => 'idem-create-asset-001'])
            ->postJson('/api/v1/assets', $payload);
        $first->assertStatus(201);

        // Second identical request with same Idempotency-Key replays cached response without duplicate creation
        $replay = $this->withHeaders(['Idempotency-Key' => 'idem-create-asset-001'])
            ->postJson('/api/v1/assets', $payload);
        $replay->assertStatus(201)
            ->assertHeader('X-Idempotency-Replayed', 'true')
            ->assertJsonPath('data.asset_tag', 'LAP-IDEM-01');

        $this->assertSame(1, Device::where('asset_tag', 'LAP-IDEM-01')->count());
    }

    public function test_gdpr_employee_anonymization_preserves_assignments_and_audit_trail(): void
    {
        $admin = User::factory()->admin()->create();
        $technician = User::factory()->technician()->create();

        $employee = Employee::create([
            'name' => 'Johnathan Doe',
            'department' => 'Finance',
            'notes' => 'Sensitive HR note',
        ]);

        $device = Device::create([
            'asset_tag' => 'LAP-GDPR-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'XPS 13',
            'cpu' => 'Intel Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'purchase_cost' => 75000.00,
            'condition' => 'good',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
        ]);

        $assignment = Assignment::create([
            'device_id' => $device->id,
            'employee_id' => $employee->id,
            'assignment_source' => 'manual',
            'assigned_at' => now()->subMonths(6),
            'unassigned_at' => now()->subDays(5),
        ]);

        // Only admin may invoke GDPR erasure
        $this->actingAs($technician)
            ->post("/employees/{$employee->id}/anonymize")
            ->assertForbidden();

        $this->actingAs($admin)
            ->post("/employees/{$employee->id}/anonymize")
            ->assertRedirect();

        $fresh = $employee->fresh();
        $this->assertTrue($fresh->is_anonymized);
        $this->assertNotNull($fresh->anonymized_at);
        $this->assertSame("Anonymized Employee #{$employee->id}", $fresh->name);
        $this->assertNull($fresh->notes);

        // Historical assignment and audit record preserved
        $this->assertDatabaseHas('assignments', ['id' => $assignment->id, 'employee_id' => $employee->id]);
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'gdpr',
            'action' => 'gdpr.employee_anonymized',
            'subject_id' => $employee->id,
        ]);
    }
}
