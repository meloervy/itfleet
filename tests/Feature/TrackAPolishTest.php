<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Stockroom;
use App\Models\User;
use App\Services\ItamTrackingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TrackAPolishTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_create_use_and_revoke_sanctum_api_token_with_audit_logging(): void
    {
        $admin = User::factory()->admin()->create();

        $createResponse = $this->actingAs($admin)
            ->post('/profile/api-tokens', [
                'name' => 'Intune Sync Connector',
                'abilities' => ['assets:read', 'discovery:write'],
            ]);

        $createResponse->assertRedirect(route('profile.edit'))
            ->assertSessionHas('plain_text_token');

        $plainToken = session('plain_text_token');
        $this->assertNotEmpty($plainToken);

        $this->assertDatabaseHas('personal_access_tokens', [
            'tokenable_id' => $admin->id,
            'name' => 'Intune Sync Connector',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'category' => 'rbac',
            'action' => 'rbac.api_token_created',
            'subject_label' => 'Intune Sync Connector',
        ]);

        // Verify token works against /api/v1/assets
        $this->withHeaders([
            'Authorization' => "Bearer {$plainToken}",
        ])->getJson('/api/v1/assets')->assertOk();

        // Verify token appears in Profile/Edit Inertia props
        $this->actingAs($admin)
            ->get('/profile')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Profile/Edit')
                ->has('api_tokens', 1)
                ->where('api_tokens.0.name', 'Intune Sync Connector')
            );

        $tokenId = $admin->tokens()->firstOrFail()->id;

        $this->actingAs($admin)
            ->delete("/profile/api-tokens/{$tokenId}")
            ->assertRedirect(route('profile.edit'));

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $tokenId]);
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'rbac',
            'action' => 'rbac.api_token_revoked',
            'subject_label' => 'Intune Sync Connector',
        ]);
    }

    public function test_openapi_spec_endpoint_returns_valid_31_document(): void
    {
        $this->getJson('/api/v1/openapi.json')
            ->assertOk()
            ->assertJsonPath('openapi', '3.1.0')
            ->assertJsonPath('components.securitySchemes.bearerAuth.type', 'http')
            ->assertJsonStructure([
                'openapi',
                'info' => ['title', 'version'],
                'paths' => [
                    '/assets',
                    '/assets/{device}',
                    '/assets/{device}/lifecycle',
                    '/assets/audit-scan',
                    '/discovery/ingest',
                    '/discovery/batch',
                    '/stockrooms',
                    '/stockrooms/{stockroom}',
                    '/audit-logs',
                ],
            ]);
    }

    public function test_cached_itam_metrics_and_nav_counts_invalidate_when_models_change(): void
    {
        $admin = User::factory()->admin()->create();
        $service = app(ItamTrackingService::class);

        // Warm caches while empty
        $this->assertSame(0, $service->getCategoryBreakdown()['laptop']);

        $this->actingAs($admin)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('nav_counts.active_devices', 0)
                ->where('nav_counts.low_stock_rooms', 0)
            );

        // Create a stockroom with min_stock_threshold=3 and 0 devices -> low_stock_rooms = 1
        $stockroom = Stockroom::create([
            'name' => 'HQ Depot',
            'code' => 'STK-HQ-01',
            'location' => 'HQ',
            'min_stock_threshold' => 3,
            'is_active' => true,
        ]);

        // Create a laptop -> category breakdown and nav_counts must update immediately
        Device::create([
            'asset_tag' => 'LAP-CACHE-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5450',
            'cpu' => 'Core Ultra 7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2026,
            'stockroom_id' => $stockroom->id,
            'condition' => 'excellent',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        $this->assertSame(1, $service->getCategoryBreakdown()['laptop']);

        $this->actingAs($admin)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('nav_counts.active_devices', 1)
                ->where('nav_counts.low_stock_rooms', 1)
            );
    }

    public function test_device_create_and_show_include_stockrooms_and_persist_phase1_fields(): void
    {
        $admin = User::factory()->admin()->create();
        $stockroom = Stockroom::create([
            'name' => 'Makati Vault',
            'code' => 'STK-MKT-01',
            'location' => 'Makati City',
            'min_stock_threshold' => 2,
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->get('/devices/create')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Devices/Create')
                ->has('stockrooms', 1)
                ->where('stockrooms.0.code', 'STK-MKT-01')
            );

        $this->actingAs($admin)
            ->post('/devices', [
                'asset_tag' => 'LAP-UI-01',
                'device_type' => 'laptop',
                'brand' => 'Lenovo',
                'model' => 'ThinkPad X1',
                'cpu' => 'Intel Core i7',
                'cpu_tier' => 'high',
                'ram_gb' => 16,
                'storage_type' => 'SSD',
                'storage_gb' => 512,
                'gpu_tier' => 'integrated',
                'year_acquired' => 2026,
                'stockroom_id' => $stockroom->id,
                'eol_date' => '2030-01-15',
                'eos_date' => '2031-01-15',
                'condition' => 'excellent',
                'status' => 'available',
                'lifecycle_stage' => 'acquisition',
            ])->assertRedirect('/devices');

        $device = Device::where('asset_tag', 'LAP-UI-01')->firstOrFail();
        $this->assertSame($stockroom->id, $device->stockroom_id);
        $this->assertSame('2030-01-15', $device->eol_date?->toDateString());
        $this->assertSame('2031-01-15', $device->eos_date?->toDateString());

        $this->actingAs($admin)
            ->get("/devices/{$device->id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Devices/Show')
                ->has('stockrooms', 1)
                ->where('device.stockroom.code', 'STK-MKT-01')
                ->where('device.asset_uuid', $device->asset_uuid)
            );
    }
}
