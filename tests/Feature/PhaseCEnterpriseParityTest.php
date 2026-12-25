<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Jobs\DeliverWebhookJob;
use App\Models\Assignment;
use App\Models\Consumable;
use App\Models\Contract;
use App\Models\Device;
use App\Models\Employee;
use App\Models\OnboardingKit;
use App\Models\RoleProfile;
use App\Models\SoftwareLicense;
use App\Models\SoftwareLicenseAssignment;
use App\Models\Stockroom;
use App\Models\StockroomAudit;
use App\Models\User;
use App\Models\WebhookSubscription;
use App\Notifications\ItamAlertNotification;
use App\Services\Sam\LicenseComplianceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class PhaseCEnterpriseParityTest extends TestCase
{
    use RefreshDatabase;

    private function createDevice(array $overrides = []): Device
    {
        return Device::create(array_merge([
            'asset_tag' => 'PHC-'.fake()->unique()->numberBetween(1000, 9999),
            'device_type' => 'laptop',
            'brand' => 'Lenovo',
            'model' => 'ThinkPad T14',
            'cpu' => 'Intel Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'purchase_cost' => 80000.00,
            'condition' => 'excellent',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
            'location' => 'Manila HQ',
        ], $overrides));
    }

    public function test_onboarding_kit_crud_and_atomic_provisioning(): void
    {
        $admin = User::factory()->admin()->create();
        $profile = RoleProfile::create([
            'name' => 'Backend Engineer',
            'min_cpu_tier' => 'mid',
            'min_ram_gb' => 16,
            'min_storage_gb' => 512,
            'requires_gpu' => false,
            'portability_required' => true,
        ]);

        $laptop = $this->createDevice(['asset_tag' => 'KIT-LAP-01', 'device_type' => 'laptop']);
        $monitor = $this->createDevice([
            'asset_tag' => 'KIT-MON-01',
            'device_type' => 'monitor',
            'brand' => 'Dell',
            'model' => 'UltraSharp U2723QE',
            'cpu' => null,
            'cpu_tier' => null,
            'ram_gb' => null,
            'storage_type' => null,
            'storage_gb' => null,
            'gpu_tier' => 'none',
        ]);

        $userLicense = SoftwareLicense::create([
            'name' => 'Slack Business+',
            'vendor' => 'Salesforce',
            'category' => 'collaboration',
            'license_type' => 'saas',
            'allocation_model' => 'per_user',
            'billing_cycle' => 'annual',
            'total_seats' => 5,
            'cost_per_seat' => 1200,
            'status' => 'active',
        ]);

        $deviceLicense = SoftwareLicense::create([
            'name' => 'CrowdStrike Falcon',
            'vendor' => 'CrowdStrike',
            'category' => 'security',
            'license_type' => 'saas',
            'allocation_model' => 'per_device',
            'billing_cycle' => 'annual',
            'total_seats' => 5,
            'cost_per_seat' => 2500,
            'status' => 'active',
        ]);

        $charger = Consumable::create([
            'sku' => 'CON-KIT-CHG',
            'name' => 'USB-C 65W Charger',
            'category' => 'charger',
            'qty_on_hand' => 4,
            'min_threshold' => 1,
        ]);

        $kitRes = $this->actingAs($admin)->postJson('/onboarding-kits', [
            'name' => 'Engineer Day-1 Kit',
            'role_profile_id' => $profile->id,
            'include_compute_device' => true,
            'accessory_device_types' => ['monitor'],
            'software_license_ids' => [$userLicense->id, $deviceLicense->id],
            'consumable_items' => [['consumable_id' => $charger->id, 'quantity' => 2]],
            'is_active' => true,
        ]);
        $kitRes->assertStatus(201);
        $kit = OnboardingKit::firstOrFail();

        $newHire = Employee::create([
            'name' => 'Nina Hire',
            'department' => 'Engineering',
            'role_profile_id' => $profile->id,
        ]);
        $offboarded = Employee::create([
            'name' => 'Former Staff',
            'department' => 'Engineering',
            'offboarded_at' => now(),
        ]);

        // Offboarded employee rejected
        $this->actingAs($admin)
            ->postJson("/onboarding-kits/{$kit->id}/provision", ['employee_id' => $offboarded->id])
            ->assertStatus(422);

        // Active new hire provisioned atomically
        $prov = $this->actingAs($admin)
            ->postJson("/onboarding-kits/{$kit->id}/provision", ['employee_id' => $newHire->id])
            ->assertOk();

        $this->assertCount(2, $prov->json('assigned_devices'));
        $this->assertCount(2, $prov->json('assigned_licenses'));
        $this->assertCount(1, $prov->json('issued_consumables'));

        $this->assertSame('assigned', $laptop->fresh()->status);
        $this->assertSame('assigned', $monitor->fresh()->status);
        $this->assertSame(2, $charger->fresh()->qty_on_hand);
        $this->assertDatabaseHas('consumable_transactions', [
            'consumable_id' => $charger->id,
            'employee_id' => $newHire->id,
            'quantity_delta' => -2,
        ]);
        $this->assertDatabaseHas('software_license_assignments', [
            'software_license_id' => $userLicense->id,
            'employee_id' => $newHire->id,
            'device_id' => null,
        ]);
        $this->assertDatabaseHas('software_license_assignments', [
            'software_license_id' => $deviceLicense->id,
            'device_id' => $laptop->id,
            'employee_id' => null,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'custody',
            'action' => 'custody.onboarding_kit_provisioned',
            'subject_id' => $newHire->id,
        ]);
    }

    public function test_bidirectional_user_deactivation_and_empty_offboarding_sync(): void
    {
        Notification::fake();

        $admin = User::factory()->admin()->create();
        $staffUser = User::factory()->create(['role' => UserRole::Employee->value]);
        $employee = Employee::create([
            'user_id' => $staffUser->id,
            'name' => 'Sam Custodian',
            'department' => 'Product',
        ]);

        $device = $this->createDevice(['asset_tag' => 'SYNC-LAP-01', 'status' => 'assigned', 'lifecycle_stage' => 'deployment']);
        Assignment::create([
            'device_id' => $device->id,
            'employee_id' => $employee->id,
            'assigned_at' => now()->subDays(10),
            'assignment_source' => 'manual',
        ]);

        // Deactivating linked user flags admins/managers for asset reclamation
        $this->actingAs($admin)
            ->post("/admin/users/{$staffUser->id}/toggle-active")
            ->assertRedirect();

        Notification::assertSentTo($admin, ItamAlertNotification::class, function (ItamAlertNotification $n): bool {
            return $n->alertType === 'rbac.deactivated_user_holds_assets';
        });
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'custody',
            'action' => 'custody.reclamation_flagged',
            'subject_id' => $employee->id,
        ]);

        // Empty employee offboarding succeeds only when allow_empty_offboard is true
        $emptyUser = User::factory()->create(['role' => UserRole::Employee->value]);
        $emptyEmp = Employee::create([
            'user_id' => $emptyUser->id,
            'name' => 'Empty Offboard',
            'department' => 'HR',
        ]);

        $this->actingAs($admin)
            ->postJson(route('employees.offboard', $emptyEmp->id), [
                'reason' => 'resignation',
                'condition' => 'good',
                'wipe_confirmed' => true,
            ])
            ->assertStatus(422);

        $this->actingAs($admin)
            ->postJson(route('employees.offboard', $emptyEmp->id), [
                'reason' => 'resignation',
                'condition' => 'good',
                'wipe_confirmed' => true,
                'allow_empty_offboard' => true,
            ])
            ->assertOk();

        $this->assertNotNull($emptyEmp->fresh()->offboarded_at);
        $this->assertFalse($emptyUser->fresh()->is_active);
    }

    public function test_per_device_license_seats_and_sam_installed_app_reconciliation(): void
    {
        $admin = User::factory()->admin()->create();
        $license = SoftwareLicense::create([
            'name' => 'Adobe Creative Cloud',
            'vendor' => 'Adobe',
            'category' => 'design',
            'license_type' => 'saas',
            'allocation_model' => 'per_device',
            'billing_cycle' => 'annual',
            'total_seats' => 2,
            'cost_per_seat' => 20000,
            'status' => 'active',
        ]);

        $d1 = $this->createDevice([
            'asset_tag' => 'SAM-01',
            'software_info' => ['installed_apps' => [['name' => 'Adobe CC'], ['name' => 'Shadow Utility']]],
        ]);
        $d2 = $this->createDevice([
            'asset_tag' => 'SAM-02',
            'software_info' => ['installed_apps' => [['name' => 'Adobe Creative Cloud'], ['name' => 'Shadow Utility']]],
        ]);
        $d3 = $this->createDevice([
            'asset_tag' => 'SAM-03',
            'software_info' => ['installed_apps' => [['name' => 'creative cloud']]],
        ]);
        $retired = $this->createDevice(['asset_tag' => 'SAM-RET', 'status' => 'retired', 'condition' => 'retired', 'lifecycle_stage' => 'retirement']);

        // Assign per-device seat to d1, reject duplicate, reject retired
        $this->actingAs($admin)->post(route('licenses.assign', $license->id), ['device_id' => $d1->id])->assertSessionHas('success');
        $this->actingAs($admin)->post(route('licenses.assign', $license->id), ['device_id' => $d1->id])->assertSessionHas('error');
        $this->actingAs($admin)->post(route('licenses.assign', $license->id), ['device_id' => $retired->id])->assertSessionHas('error');

        $this->assertSame(1, SoftwareLicenseAssignment::where('software_license_id', $license->id)->where('device_id', $d1->id)->count());

        $compliance = app(LicenseComplianceService::class)->evaluateFleetCompliance();
        $this->assertSame(1, $compliance['over_allocated_count']);
        $this->assertSame(1, $compliance['total_true_up_deficit']);
        $this->assertEqualsWithDelta(20000.0, $compliance['estimated_true_up_cost_php'], 0.01);
        $this->assertSame(1, $compliance['untracked_apps_count']);
        $this->assertSame('Shadow Utility', $compliance['untracked_software'][0]['name']);

        $licRow = $compliance['licenses'][0];
        $this->assertCount(2, $licRow['unassigned_install_devices']); // d2 and d3
        $this->assertNotNull($d2->id);
        $this->assertNotNull($d3->id);
    }

    public function test_stockroom_audit_campaign_and_standalone_scan_protect_assigned_devices(): void
    {
        $admin = User::factory()->admin()->create();
        $roomA = Stockroom::create(['name' => 'Alpha Hub', 'code' => 'STK-ALP', 'location' => 'Manila', 'min_stock_threshold' => 1, 'is_active' => true]);
        $roomB = Stockroom::create(['name' => 'Beta Hub', 'code' => 'STK-BET', 'location' => 'Cebu', 'min_stock_threshold' => 1, 'is_active' => true]);

        $expected1 = $this->createDevice(['asset_tag' => 'AUD-EXP-1', 'barcode' => 'BC-AUD-1', 'stockroom_id' => $roomA->id, 'location' => 'Manila']);
        $expected2 = $this->createDevice(['asset_tag' => 'AUD-EXP-2', 'barcode' => 'BC-AUD-2', 'stockroom_id' => $roomA->id, 'location' => 'Manila']);
        $otherRoom = $this->createDevice(['asset_tag' => 'AUD-OTH-1', 'barcode' => 'BC-OTH-1', 'stockroom_id' => $roomB->id, 'location' => 'Cebu']);
        $assigned = $this->createDevice(['asset_tag' => 'AUD-ASG-1', 'barcode' => 'BC-ASG-1', 'stockroom_id' => $roomB->id, 'location' => 'Cebu', 'status' => 'assigned', 'lifecycle_stage' => 'deployment']);

        // Standalone scan on assigned device must NOT overwrite stockroom_id/location
        $this->actingAs($admin)
            ->postJson('/stockrooms/scan-audit', [
                'identifier' => 'BC-ASG-1',
                'stockroom_id' => $roomA->id,
                'reconcile' => true,
            ])
            ->assertOk()
            ->assertJsonPath('custody_mismatch', true)
            ->assertJsonPath('reconciled', false);

        $this->assertSame($roomB->id, $assigned->fresh()->stockroom_id);

        // Start audit campaign on Room A (expected = 2)
        $startRes = $this->actingAs($admin)
            ->postJson("/stockrooms/{$roomA->id}/audits", ['notes' => 'Q4 Count'])
            ->assertStatus(201)
            ->assertJsonPath('data.expected_count', 2);

        $audit = StockroomAudit::findOrFail($startRes->json('data.id'));

        $this->actingAs($admin)->postJson("/stockrooms/audits/{$audit->id}/scan", ['identifier' => 'BC-AUD-1'])->assertOk();
        $this->actingAs($admin)->postJson("/stockrooms/audits/{$audit->id}/scan", ['identifier' => 'BC-OTH-1'])->assertOk();
        $this->actingAs($admin)->postJson("/stockrooms/audits/{$audit->id}/scan", ['identifier' => 'BC-ASG-1', 'reconcile' => true])->assertOk();
        $this->actingAs($admin)->postJson("/stockrooms/audits/{$audit->id}/scan", ['identifier' => 'UNKNOWN-999'])->assertOk();

        // Assigned device location must still remain Room B
        $this->assertSame($roomB->id, $assigned->fresh()->stockroom_id);

        $completeRes = $this->actingAs($admin)
            ->postJson("/stockrooms/audits/{$audit->id}/complete")
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.verified_count', 1)
            ->assertJsonPath('data.missing_count', 1)
            ->assertJsonPath('data.unexpected_count', 1)
            ->assertJsonPath('data.custody_mismatch_count', 1);

        $this->assertNotNull($expected1->fresh()->last_audited_at);
        $this->assertNotNull($expected2->id);
        $this->assertNotNull($otherRoom->id);
        $this->assertSame('missing', collect($completeRes->json('data.items'))->firstWhere('device_id', $expected2->id)['result']);
    }

    public function test_bulk_hardware_csv_preview_and_import_validate_rows_and_resolve_stockrooms(): void
    {
        $admin = User::factory()->admin()->create();
        $stockroom = Stockroom::create(['name' => 'HQ Depot', 'code' => 'STK-HQ-CSV', 'location' => 'Makati', 'min_stock_threshold' => 1, 'is_active' => true]);
        $this->createDevice(['asset_tag' => 'CSV-DUP-01']);

        $csvContent = implode("\n", [
            'asset_tag,device_type,brand,model,serial_number,barcode,cpu,cpu_tier,ram_gb,storage_type,storage_gb,stockroom_code,purchase_cost',
            'CSV-NEW-01,laptop,Dell,Latitude 7450,SN-CSV-01,BC-CSV-01,Core Ultra 7,high,16,SSD,512,STK-HQ-CSV,85000',
            'CSV-MON-01,monitor,LG,27UP850,SN-CSV-02,BC-CSV-02,,,,,,STK-HQ-CSV,24000',
            'CSV-DUP-01,laptop,HP,EliteBook,SN-CSV-03,BC-CSV-03,Core i5,mid,16,SSD,512,STK-HQ-CSV,60000',
            'CSV-BAD-CPU,laptop,Acer,Swift,SN-CSV-04,BC-CSV-04,,,,,,STK-HQ-CSV,45000',
            'CSV-BAD-TYP,toaster,Acme,ToastX,SN-CSV-05,BC-CSV-05,,,,,,STK-HQ-CSV,1000',
        ]);

        $file = UploadedFile::fake()->createWithContent('hardware.csv', $csvContent);

        // Dry-run preview must not mutate DB
        $preview = $this->actingAs($admin)
            ->postJson(route('devices.import.csv.preview'), ['file' => $file])
            ->assertOk()
            ->assertJsonPath('total_rows', 5)
            ->assertJsonPath('valid_count', 2)
            ->assertJsonPath('error_count', 3);

        $this->assertDatabaseMissing('devices', ['asset_tag' => 'CSV-NEW-01']);
        $this->assertCount(3, $preview->json('errors'));

        // Commit import inserts valid 2 rows and skips 3 invalid rows
        $file2 = UploadedFile::fake()->createWithContent('hardware.csv', $csvContent);
        $this->actingAs($admin)
            ->postJson(route('devices.import.csv'), ['file' => $file2])
            ->assertOk()
            ->assertJsonPath('imported_count', 2)
            ->assertJsonPath('skipped_count', 3);

        $importedLaptop = Device::where('asset_tag', 'CSV-NEW-01')->firstOrFail();
        $this->assertSame($stockroom->id, $importedLaptop->stockroom_id);
        $this->assertSame('Makati', $importedLaptop->location);
        $this->assertDatabaseHas('lifecycle_events', ['device_id' => $importedLaptop->id, 'from_stage' => 'csv_import']);
        $this->assertDatabaseHas('audit_logs', ['category' => 'asset', 'action' => 'asset.bulk_csv_imported']);
    }

    public function test_governance_command_expires_contracts_and_deduplicates_alerts(): void
    {
        Queue::fake();
        $admin = User::factory()->admin()->create();

        $expiredContract = Contract::create([
            'contract_number' => 'CTR-PAST-01',
            'title' => 'Expired SLA',
            'contract_type' => 'support',
            'status' => 'active',
            'start_date' => now()->subYears(2)->toDateString(),
            'end_date' => now()->subDay()->toDateString(),
            'notice_days' => 30,
            'annual_value' => 10000,
        ]);

        $this->createDevice([
            'asset_tag' => 'GOV-WRN-01',
            'warranty_expiry' => now()->addDays(15)->toDateString(),
            'eol_date' => now()->addDays(30)->toDateString(),
            'software_info' => ['installed_apps' => [['name' => 'Suite Pro']]],
        ]);
        $this->createDevice([
            'asset_tag' => 'GOV-WRN-02',
            'software_info' => ['installed_apps' => [['name' => 'Suite Pro']]],
        ]);
        SoftwareLicense::create([
            'name' => 'Suite Pro',
            'vendor' => 'VendorX',
            'category' => 'productivity',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 1,
            'cost_per_seat' => 5000,
            'renewal_date' => now()->addDays(10)->toDateString(),
            'status' => 'active',
        ]);

        $this->artisan('itam:run-governance-checks')->assertExitCode(0);
        $this->assertSame('expired', $expiredContract->fresh()->status);

        $firstCount = $admin->unreadNotifications()->count();
        $this->assertGreaterThanOrEqual(5, $firstCount); // expired contract, warranty, eol, license renewal, SAM deficit

        // Second immediate run must NOT insert duplicate unread notifications
        $this->artisan('itam:run-governance-checks')->assertExitCode(0);
        $this->assertSame($firstCount, $admin->unreadNotifications()->count());
    }

    public function test_demo_mode_simulates_webhooks_and_rate_limits_demo_reset(): void
    {
        config()->set('itam.demo_mode', true);
        config()->set('itam.allow_live_webhooks_in_demo', false);

        Http::fake();
        $hook = WebhookSubscription::create([
            'name' => 'Demo Hook',
            'url' => 'https://demo-hook.example.test/events',
            'secret' => 'demo-webhook-secret-1234',
            'events' => ['asset.state_changed'],
            'is_active' => true,
        ]);

        $job = new DeliverWebhookJob($hook->id, 'asset.state_changed', ['test' => true]);
        $job->handle();

        Http::assertNothingSent();
        $this->assertSame(200, $hook->fresh()->last_status_code);
        $this->assertDatabaseHas('audit_logs', ['category' => 'system', 'action' => 'webhook.demo_simulated']);

        // Verify throttle:6,1 on /demo/reset triggers 429 on 7th attempt
        for ($i = 0; $i < 6; $i++) {
            $res = $this->post('/demo/reset');
            $this->assertNotSame(429, $res->status());
        }

        $this->post('/demo/reset')->assertStatus(429);
    }
}
