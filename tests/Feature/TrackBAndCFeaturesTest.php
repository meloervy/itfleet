<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Events\LowStockDetected;
use App\Jobs\DeliverWebhookJob;
use App\Models\Assignment;
use App\Models\Contract;
use App\Models\Device;
use App\Models\Employee;
use App\Models\MaintenanceLog;
use App\Models\SoftwareLicense;
use App\Models\SoftwareLicenseAssignment;
use App\Models\Stockroom;
use App\Models\User;
use App\Models\WebhookSubscription;
use App\Notifications\ItamAlertNotification;
use App\Services\Financial\DepreciationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class TrackBAndCFeaturesTest extends TestCase
{
    use RefreshDatabase;

    public function test_contracts_crud_and_opt_out_notice_window(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post('/contracts', [
            'title' => 'Microsoft Enterprise Agreement 2026',
            'contract_type' => 'ela',
            'status' => 'active',
            'start_date' => now()->subYear()->toDateString(),
            'end_date' => now()->addDays(25)->toDateString(),
            'notice_days' => 60,
            'auto_renew' => true,
            'annual_value' => 1250000.00,
        ])->assertRedirect();

        $contract = Contract::firstOrFail();
        $this->assertStringStartsWith('CTR-', $contract->contract_number);
        $this->assertTrue($contract->is_within_notice_window);

        $this->actingAs($admin)->get('/contracts')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Contracts/Index')
                ->has('contracts.data', 1)
                ->where('stats.expiring_soon', 1)
            );
    }

    public function test_depreciation_methods_tco_and_erp_journal_csv_export(): void
    {
        $admin = User::factory()->admin()->create();
        $service = app(DepreciationService::class);

        $purchaseDate = now()->subYears(2)->toDateString();

        $slDevice = Device::create([
            'asset_tag' => 'LAP-SL-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 7440',
            'cpu' => 'Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => now()->subYears(2)->year,
            'purchase_cost' => 100000.00,
            'purchase_date' => $purchaseDate,
            'depreciation_rate_percent' => 20.0,
            'depreciation_method' => 'straight_line',
            'useful_life_years' => 5,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'deployment',
        ]);

        $ddbDevice = Device::create([
            'asset_tag' => 'LAP-DDB-01',
            'device_type' => 'laptop',
            'brand' => 'Apple',
            'model' => 'MacBook Pro',
            'cpu' => 'M4 Pro',
            'cpu_tier' => 'workstation',
            'ram_gb' => 32,
            'storage_type' => 'SSD',
            'storage_gb' => 1024,
            'gpu_tier' => 'integrated',
            'year_acquired' => now()->subYears(2)->year,
            'purchase_cost' => 100000.00,
            'purchase_date' => $purchaseDate,
            'depreciation_method' => 'double_declining',
            'useful_life_years' => 5,
            'salvage_value' => 10000.00,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'deployment',
        ]);

        $sydDevice = Device::create([
            'asset_tag' => 'LAP-SYD-01',
            'device_type' => 'laptop',
            'brand' => 'Lenovo',
            'model' => 'ThinkPad P1',
            'cpu' => 'Core i9',
            'cpu_tier' => 'workstation',
            'ram_gb' => 32,
            'storage_type' => 'SSD',
            'storage_gb' => 1024,
            'gpu_tier' => 'dedicated-entry',
            'year_acquired' => now()->subYears(2)->year,
            'purchase_cost' => 100000.00,
            'purchase_date' => $purchaseDate,
            'depreciation_method' => 'sum_of_years_digits',
            'useful_life_years' => 5,
            'salvage_value' => 10000.00,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'deployment',
        ]);

        // After 2 years on 5-year 100k asset: SL ~ 60k, DDB (40%/yr) ~ 36k, SYD (5/15 + 4/15 = 9/15 of 90k = 54k depr) ~ 46k
        $this->assertEqualsWithDelta(60000.0, $slDevice->current_book_value, 1000.0);
        $this->assertEqualsWithDelta(36000.0, $ddbDevice->current_book_value, 1000.0);
        $this->assertEqualsWithDelta(46000.0, $sydDevice->current_book_value, 1000.0);

        MaintenanceLog::create([
            'device_id' => $slDevice->id,
            'type' => 'repair',
            'title' => 'Battery Replacement',
            'description' => 'Replaced degraded battery pack.',
            'cost' => 4500.00,
            'status' => 'completed',
            'started_at' => now()->subDays(5),
        ]);

        $assetTco = $service->calculateAssetTco($slDevice);
        $this->assertSame(104500.00, $assetTco['total_tco']);

        $employee = Employee::create(['name' => 'Alex Rivera', 'department' => 'Engineering']);
        Assignment::create([
            'device_id' => $slDevice->id,
            'employee_id' => $employee->id,
            'assignment_source' => 'manual',
            'assigned_at' => now()->subDays(10),
        ]);
        $license = SoftwareLicense::create([
            'name' => 'JetBrains All Products',
            'vendor' => 'JetBrains',
            'category' => 'development',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 10,
            'cost_per_seat' => 12000.00,
            'status' => 'active',
        ]);
        SoftwareLicenseAssignment::create([
            'software_license_id' => $license->id,
            'employee_id' => $employee->id,
            'assigned_at' => now()->subDays(10),
        ]);

        $empTco = $service->calculateEmployeeTco($employee);
        $this->assertSame(116500.00, $empTco['total_tco']);

        $this->actingAs($admin)
            ->get('/devices/export/depreciation-journal')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8');
    }

    public function test_governance_command_flags_ghost_assets_contracts_and_low_stock_notifies_admins(): void
    {
        Notification::fake();

        $admin = User::factory()->admin()->create();
        $manager = User::factory()->manager()->create();

        $ghost = Device::create([
            'asset_tag' => 'LAP-GHOST-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5430',
            'cpu' => 'Core i5',
            'cpu_tier' => 'mid',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2024,
            'condition' => 'good',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
            'last_seen_at' => now()->subDays(60),
        ]);

        $contract = Contract::create([
            'contract_number' => 'CTR-EXP-001',
            'title' => 'Support Renewal',
            'contract_type' => 'support',
            'status' => 'active',
            'start_date' => now()->subYear()->toDateString(),
            'end_date' => now()->addDays(15)->toDateString(),
            'notice_days' => 30,
            'annual_value' => 50000,
            'owner_user_id' => $admin->id,
        ]);

        $this->artisan('itam:run-governance-checks')->assertExitCode(0);

        $this->assertTrue($ghost->fresh()->is_stale);
        $this->assertNotNull($ghost->fresh()->flagged_stale_at);
        $this->assertSame('expiring_soon', $contract->fresh()->status);

        Notification::assertSentTo([$admin, $manager], ItamAlertNotification::class);

        $stockroom = Stockroom::create([
            'name' => 'South Hub',
            'code' => 'STK-STH-01',
            'location' => 'Alabang',
            'min_stock_threshold' => 5,
            'is_active' => true,
        ]);

        LowStockDetected::dispatch($stockroom, 1, 5);
        Notification::assertSentTo($admin, ItamAlertNotification::class);
    }

    public function test_employee_self_service_portal_attestation_and_lost_stolen_reporting(): void
    {
        Notification::fake();
        Queue::fake();

        $admin = User::factory()->admin()->create();
        $employeeUser = User::factory()->create(['role' => UserRole::Employee->value]);
        $employee = Employee::create([
            'user_id' => $employeeUser->id,
            'name' => $employeeUser->name,
            'department' => 'Product',
        ]);

        $device = Device::create([
            'asset_tag' => 'LAP-SELF-01',
            'device_type' => 'laptop',
            'brand' => 'Apple',
            'model' => 'MacBook Air M3',
            'cpu' => 'Apple M3',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'condition' => 'excellent',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
        ]);

        Assignment::create([
            'device_id' => $device->id,
            'employee_id' => $employee->id,
            'assignment_source' => 'manual',
            'assigned_at' => now()->subDays(14),
        ]);

        WebhookSubscription::create([
            'name' => 'Security Webhook',
            'url' => 'https://secops.example.test/webhook',
            'secret' => 'super-secret-signing-key-1234',
            'events' => ['asset.lost_stolen'],
            'is_active' => true,
        ]);

        $this->actingAs($employeeUser)
            ->get('/my-assets')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('SelfService/Index')
                ->has('assigned_devices', 1)
            );

        $this->actingAs($employeeUser)
            ->post("/my-assets/{$device->id}/attest")
            ->assertRedirect();

        $this->assertNotNull($device->fresh()->last_attested_at);

        $this->actingAs($employeeUser)
            ->post("/my-assets/{$device->id}/report-lost", [
                'notes' => 'Left at airport lounge.',
            ])->assertRedirect();

        $this->assertNotNull($device->fresh()->loss_incident_id);
        Notification::assertSentTo($admin, ItamAlertNotification::class);
        Queue::assertPushed(DeliverWebhookJob::class);
    }

    public function test_outbound_webhooks_crud_encrypted_secret_and_hmac_delivery(): void
    {
        $admin = User::factory()->admin()->create();
        $secret = 'my-ultra-secret-webhook-key-2026';

        $this->actingAs($admin)->post('/admin/webhooks', [
            'name' => 'SIEM Connector',
            'url' => 'https://siem.example.test/events',
            'secret' => $secret,
            'events' => ['asset.state_changed'],
            'is_active' => true,
        ])->assertRedirect();

        $hook = WebhookSubscription::firstOrFail();
        $rawSecret = DB::table('webhook_subscriptions')->where('id', $hook->id)->value('secret');
        $this->assertNotSame($secret, $rawSecret);
        $this->assertSame($secret, $hook->secret);

        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        $job = new DeliverWebhookJob($hook->id, 'asset.state_changed', ['asset_tag' => 'LAP-001']);
        $job->handle();

        Http::assertSent(function (ClientRequest $request) use ($secret): bool {
            $expected = 'sha256='.hash_hmac('sha256', $request->body(), $secret);

            return $request->header('X-ITFleet-Event')[0] === 'asset.state_changed'
                && $request->header('X-ITFleet-Signature')[0] === $expected;
        });

        $this->assertSame(200, $hook->fresh()->last_status_code);
        $this->assertSame(0, $hook->fresh()->failure_count);
    }

    public function test_sqlite_hot_backup_command_creates_valid_sqlite_file(): void
    {
        $sourceDb = sys_get_temp_dir().'/itfleet_src_'.uniqid().'.sqlite';
        $backupDb = sys_get_temp_dir().'/itfleet_bak_'.uniqid().'.sqlite';
        touch($sourceDb);

        try {
            $pdo = new \PDO("sqlite:{$sourceDb}");
            $pdo->exec('CREATE TABLE sample (id INTEGER PRIMARY KEY, name TEXT);');
            $pdo->exec("INSERT INTO sample (name) VALUES ('verified');");
            $pdo = null;

            config([
                'database.connections.sqlite_backup_test' => [
                    'driver' => 'sqlite',
                    'database' => $sourceDb,
                    'prefix' => '',
                ],
            ]);

            $this->artisan('itam:backup-sqlite', [
                '--connection' => 'sqlite_backup_test',
                '--output' => $backupDb,
            ])->assertExitCode(0);

            $this->assertFileExists($backupDb);
            $this->assertGreaterThan(0, filesize($backupDb));

            $verifyPdo = new \PDO("sqlite:{$backupDb}");
            $count = (int) $verifyPdo->query('SELECT COUNT(*) FROM sample')->fetchColumn();
            $this->assertSame(1, $count);
            $verifyPdo = null;
        } finally {
            DB::purge('sqlite_backup_test');
            @unlink($sourceDb);
            @unlink($backupDb);
        }
    }

    public function test_regional_abac_in_device_policy_scopes_regional_managers(): void
    {
        $admin = User::factory()->admin()->create(['region' => 'APAC']);
        $apacManager = User::factory()->manager()->create(['region' => 'APAC']);
        $globalManager = User::factory()->manager()->create(['region' => null]);

        $emeaStockroom = Stockroom::create([
            'name' => 'London Vault',
            'code' => 'STK-LDN-01',
            'location' => 'London',
            'region' => 'EMEA',
            'min_stock_threshold' => 2,
            'is_active' => true,
        ]);

        $apacStockroom = Stockroom::create([
            'name' => 'Manila Vault',
            'code' => 'STK-MNL-99',
            'location' => 'Manila',
            'region' => 'APAC',
            'min_stock_threshold' => 2,
            'is_active' => true,
        ]);

        $emeaDevice = Device::create([
            'asset_tag' => 'LAP-EMEA-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'cpu' => 'Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'stockroom_id' => $emeaStockroom->id,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        $apacDevice = Device::create([
            'asset_tag' => 'LAP-APAC-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'cpu' => 'Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'stockroom_id' => $apacStockroom->id,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        // APAC manager blocked from EMEA asset lifecycle transition (403)
        $this->actingAs($apacManager)
            ->post("/devices/{$emeaDevice->id}/lifecycle", ['to_stage' => 'deployment'])
            ->assertForbidden();

        // APAC manager allowed for APAC asset
        $this->actingAs($apacManager)
            ->post("/devices/{$apacDevice->id}/lifecycle", ['to_stage' => 'deployment'])
            ->assertRedirect();

        // Global manager (null region) and Admin allowed across EMEA
        $this->actingAs($globalManager)
            ->post("/devices/{$emeaDevice->id}/lifecycle", ['to_stage' => 'maintenance'])
            ->assertRedirect();

        $this->actingAs($admin)
            ->post("/devices/{$emeaDevice->id}/lifecycle", ['to_stage' => 'deployment'])
            ->assertRedirect();
    }
}
