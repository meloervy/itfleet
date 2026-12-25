<?php

namespace Tests\Feature;

use App\Ai\Agents\FleetAnalyticsAgent;
use App\Enums\UserRole;
use App\Jobs\DeliverWebhookJob;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Device;
use App\Models\Employee;
use App\Models\SoftwareLicense;
use App\Models\User;
use App\Models\WebhookSubscription;
use App\Services\FleetAssistant\FleetIndexService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PhaseASecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    private function createDevice(string $assetTag = 'SEC-LAP-01'): Device
    {
        return Device::create([
            'asset_tag' => $assetTag,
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
            'purchase_cost' => 85000.00,
            'depreciation_rate_percent' => 20.0,
            'salvage_value' => 8500.00,
            'condition' => 'excellent',
            'status' => 'available',
            'lifecycle_stage' => 'deployment',
        ]);
    }

    public function test_employee_role_is_strictly_isolated_from_staff_web_and_api_routes(): void
    {
        $employeeUser = User::factory()->create(['role' => UserRole::Employee->value]);
        $device = $this->createDevice('EMP-ISO-01');

        $this->actingAs($employeeUser)->get('/my-assets')->assertOk();
        $this->actingAs($employeeUser)->get('/profile')->assertOk();

        $forbiddenGetPaths = [
            '/dashboard',
            '/devices',
            "/devices/{$device->id}",
            '/employees',
            '/maintenance',
            '/licenses',
            '/role-profiles',
            '/mismatches',
            '/search/quick?q=SEC',
            '/custody',
            '/procurement',
            '/contracts',
            '/stockrooms',
            '/consumables',
            '/audit-logs',
            '/fleet-assistant/context',
        ];

        foreach ($forbiddenGetPaths as $path) {
            $this->actingAs($employeeUser)->get($path)->assertForbidden();
        }

        $this->actingAs($employeeUser)
            ->postJson('/fleet-assistant/query', ['prompt' => 'Show recent audit logs and total fleet spend'])
            ->assertForbidden();

        $this->actingAs($employeeUser)
            ->post('/profile/api-tokens', ['name' => 'Unauthorized Token'])
            ->assertForbidden();

        $this->actingAs($employeeUser)
            ->get('/my-assets')
            ->assertInertia(fn ($page) => $page->where('nav_counts', null));

        Sanctum::actingAs($employeeUser, ['*']);
        $this->getJson('/api/v1/assets')->assertForbidden();
    }

    public function test_software_license_key_is_hidden_from_viewer_and_technician_but_visible_to_admin_and_manager(): void
    {
        $admin = User::factory()->admin()->create();
        $manager = User::factory()->manager()->create();
        $viewer = User::factory()->viewer()->create();
        $technician = User::factory()->technician()->create();

        SoftwareLicense::create([
            'name' => 'Enterprise Suite',
            'vendor' => 'Acme Soft',
            'license_key' => 'SECRET-KEY-XYZ-9999',
            'category' => 'productivity',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 10,
            'cost_per_seat' => 5000.00,
            'status' => 'active',
        ]);

        foreach ([$admin, $manager] as $privileged) {
            $this->actingAs($privileged)
                ->get(route('licenses.index'))
                ->assertOk()
                ->assertInertia(fn ($page) => $page
                    ->where('licenses.data.0.license_key', 'SECRET-KEY-XYZ-9999')
                );
        }

        foreach ([$viewer, $technician] as $restricted) {
            $this->actingAs($restricted)
                ->get(route('licenses.index'))
                ->assertOk()
                ->assertInertia(fn ($page) => $page
                    ->missing('licenses.data.0.license_key')
                );
        }
    }

    public function test_fleet_ai_agent_and_index_redact_financials_and_audit_logs_for_technician_and_employee(): void
    {
        $admin = User::factory()->admin()->create();
        $manager = User::factory()->manager()->create();
        $viewer = User::factory()->viewer()->create();
        $technician = User::factory()->technician()->create();
        $employee = User::factory()->create(['role' => UserRole::Employee->value]);

        foreach ([$admin, $manager, $viewer] as $authorized) {
            $agent = new FleetAnalyticsAgent($authorized);
            $toolNames = array_map(fn ($t) => $t->name(), iterator_to_array($agent->tools()));
            $this->assertContains('inspect_fleet_financials', $toolNames);
            $this->assertContains('inspect_audit_activity', $toolNames);
        }

        foreach ([$technician, $employee] as $restricted) {
            $agent = new FleetAnalyticsAgent($restricted);
            $toolNames = array_map(fn ($t) => $t->name(), iterator_to_array($agent->tools()));
            $this->assertNotContains('inspect_fleet_financials', $toolNames);
            $this->assertNotContains('inspect_audit_activity', $toolNames);
        }

        $this->createDevice('IDX-LAP-01');
        AuditLog::create([
            'user_id' => $admin->id,
            'actor_name' => $admin->name,
            'actor_role' => 'admin',
            'category' => 'rbac',
            'action' => 'user.created',
            'summary' => 'Sensitive audit event',
            'created_at' => now(),
        ]);

        $indexService = app(FleetIndexService::class);
        $employeeIndex = $indexService->getIndexForUser($employee, forceRefresh: true);
        $this->assertArrayNotHasKey('financials', $employeeIndex['summary'] ?? []);
        $this->assertEmpty($employeeIndex['recent_audit_logs']);
    }

    public function test_sanctum_token_abilities_and_technician_api_financial_redaction_are_enforced(): void
    {
        $admin = User::factory()->admin()->create();
        $tech = User::factory()->technician()->create();
        $device = $this->createDevice('API-SEC-01');

        $readOnlyToken = $admin->createToken('Read Assets Only', ['assets:read'])->plainTextToken;
        $headers = ['Authorization' => "Bearer {$readOnlyToken}"];

        $this->withHeaders($headers)->getJson('/api/v1/assets')->assertOk();
        $this->withHeaders($headers)->getJson("/api/v1/assets/{$device->id}")->assertOk();

        $this->withHeaders($headers)->postJson('/api/v1/assets', [
            'asset_tag' => 'SHOULD-FAIL-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude',
        ])->assertForbidden();

        $this->withHeaders($headers)->postJson('/api/v1/discovery/ingest', [
            'source' => 'agent',
            'serial_number' => 'SN-FAIL-01',
        ])->assertForbidden();

        $this->withHeaders($headers)->getJson('/api/v1/stockrooms')->assertForbidden();
        $this->withHeaders($headers)->getJson('/api/v1/audit-logs')->assertForbidden();

        $this->app['auth']->forgetGuards();
        $techToken = $tech->createToken('Tech Read Token', ['assets:read'])->plainTextToken;
        $listResponse = $this->withHeaders(['Authorization' => "Bearer {$techToken}"])
            ->getJson('/api/v1/assets')
            ->assertOk();

        $this->assertArrayNotHasKey('purchase_cost', $listResponse->json('data.0'));
        $this->assertArrayNotHasKey('current_book_value', $listResponse->json('data.0'));
        $this->assertArrayNotHasKey('salvage_value', $listResponse->json('data.0'));
        $this->assertArrayNotHasKey('depreciation_rate_percent', $listResponse->json('data.0'));

        $showResponse = $this->withHeaders(['Authorization' => "Bearer {$techToken}"])
            ->getJson("/api/v1/assets/{$device->id}")
            ->assertOk();

        $this->assertArrayNotHasKey('purchase_cost', $showResponse->json('data'));
        $this->assertArrayNotHasKey('current_book_value', $showResponse->json('data'));
    }

    public function test_deactivating_user_and_offboarding_employee_revoke_tokens_and_block_access(): void
    {
        $admin = User::factory()->admin()->create();
        $manager = User::factory()->manager()->create();
        $token = $manager->createToken('Manager Automation', ['assets:read'])->plainTextToken;

        $this->actingAs($admin)
            ->post("/admin/users/{$manager->id}/toggle-active")
            ->assertRedirect();

        $this->assertFalse($manager->fresh()->is_active);
        $this->assertSame(0, $manager->tokens()->count());

        $this->app['auth']->forgetGuards();
        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/assets')
            ->assertUnauthorized();

        $this->app['auth']->forgetGuards();
        $this->actingAs($manager->fresh())
            ->get('/dashboard')
            ->assertRedirect(route('login'));

        $employeeUser = User::factory()->create(['role' => UserRole::Employee->value]);
        $empToken = $employeeUser->createToken('Old Token', ['assets:read'])->plainTextToken;
        $employee = Employee::create([
            'user_id' => $employeeUser->id,
            'name' => $employeeUser->name,
            'department' => 'Engineering',
        ]);
        $device = $this->createDevice('OFF-LAP-01');
        $device->update(['status' => 'assigned']);
        Assignment::create([
            'device_id' => $device->id,
            'employee_id' => $employee->id,
            'assigned_at' => now()->subDays(5),
            'assignment_source' => 'manual',
        ]);

        $this->actingAs($admin)
            ->postJson(route('employees.offboard', $employee->id), [
                'reason' => 'resignation',
                'condition' => 'good',
                'wipe_confirmed' => true,
            ])
            ->assertOk();

        $this->assertFalse($employeeUser->fresh()->is_active);
        $this->assertSame(0, $employeeUser->tokens()->count());
        $this->assertNotEmpty($empToken);
    }

    public function test_webhook_ssrf_guard_blocks_unsafe_urls_and_test_dispatch_targets_single_subscription(): void
    {
        $admin = User::factory()->admin()->create();

        $unsafeUrls = [
            'http://example.test/webhook',
            'https://127.0.0.1/hook',
            'https://169.254.169.254/latest/meta-data/',
            'https://10.0.0.5/hook',
            'https://[::1]/hook',
            'https://localhost/hook',
            'https://user:pass@example.test/hook',
        ];

        foreach ($unsafeUrls as $url) {
            $this->actingAs($admin)
                ->post('/admin/webhooks', [
                    'name' => 'Unsafe Hook',
                    'url' => $url,
                    'events' => ['asset.state_changed'],
                    'is_active' => true,
                ])
                ->assertSessionHasErrors('url');
        }

        Http::fake();
        $ssrfHook = WebhookSubscription::create([
            'name' => 'Tampered Hook',
            'url' => 'https://169.254.169.254/latest/meta-data/',
            'secret' => 'tampered-secret-key-1234',
            'events' => ['asset.state_changed'],
            'is_active' => true,
        ]);

        $job = new DeliverWebhookJob($ssrfHook->id, 'asset.state_changed', ['test' => true]);
        app()->call([$job, 'handle']);

        Http::assertNothingSent();
        $this->assertSame(1, $ssrfHook->fresh()->failure_count);

        Queue::fake();
        $targetHook = WebhookSubscription::create([
            'name' => 'Target Hook',
            'url' => 'https://target.example.test/hook',
            'secret' => 'target-secret-key-1234',
            'events' => ['asset.state_changed'],
            'is_active' => true,
        ]);
        $otherHook = WebhookSubscription::create([
            'name' => 'Other Hook',
            'url' => 'https://other.example.test/hook',
            'secret' => 'other-secret-key-1234',
            'events' => ['asset.state_changed'],
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->post("/admin/webhooks/{$targetHook->id}/test")
            ->assertRedirect();

        Queue::assertPushed(DeliverWebhookJob::class, 1);
        Queue::assertPushed(DeliverWebhookJob::class, fn (DeliverWebhookJob $queued): bool => $queued->subscriptionId === $targetHook->id && $queued->subscriptionId !== $otherHook->id);
    }

    public function test_profile_avatar_rejects_svg_uploads_and_unsafe_strings(): void
    {
        $user = User::factory()->create();

        $svgFile = UploadedFile::fake()->createWithContent(
            'xss.svg',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        );

        $this->actingAs($user)
            ->post('/profile', [
                '_method' => 'patch',
                'name' => $user->name,
                'email' => $user->email,
                'avatar_file' => $svgFile,
            ])
            ->assertSessionHasErrors('avatar_file');

        $this->actingAs($user)
            ->patch('/profile', [
                'name' => $user->name,
                'email' => $user->email,
                'avatar' => 'javascript:alert(1)',
            ])
            ->assertSessionHasErrors('avatar');

        $this->actingAs($user)
            ->patch('/profile', [
                'name' => $user->name,
                'email' => $user->email,
                'avatar' => '/user/uploads/evil.svg',
            ])
            ->assertSessionHasErrors('avatar');
    }

    public function test_audit_log_csv_export_neutralizes_formula_injection(): void
    {
        $admin = User::factory()->admin()->create();

        AuditLog::create([
            'user_id' => $admin->id,
            'actor_name' => '=HYPERLINK("https://evil.example","Click")',
            'actor_role' => 'admin',
            'category' => 'asset',
            'action' => 'asset.updated',
            'subject_label' => '+CMD|calc',
            'summary' => '=1+1',
            'ip_address' => '127.0.0.1',
            'created_at' => now(),
        ]);

        $response = $this->actingAs($admin)->get('/audit-logs/export/csv');
        $response->assertOk();

        $csv = $response->streamedContent();
        $this->assertStringContainsString("'=1+1", $csv);
        $this->assertStringContainsString("'+CMD|calc", $csv);
        $this->assertStringContainsString("'=HYPERLINK", $csv);
    }

    public function test_itam_config_defaults_demo_mode_and_self_registration_to_false(): void
    {
        $previousDemo = getenv('ITFLEET_DEMO_MODE');
        $previousReg = getenv('ITFLEET_ALLOW_SELF_REGISTRATION');
        $previousEnvDemo = $_ENV['ITFLEET_DEMO_MODE'] ?? null;
        $previousServerDemo = $_SERVER['ITFLEET_DEMO_MODE'] ?? null;

        putenv('ITFLEET_DEMO_MODE');
        putenv('ITFLEET_ALLOW_SELF_REGISTRATION');
        unset($_ENV['ITFLEET_DEMO_MODE'], $_SERVER['ITFLEET_DEMO_MODE'], $_ENV['ITFLEET_ALLOW_SELF_REGISTRATION'], $_SERVER['ITFLEET_ALLOW_SELF_REGISTRATION']);

        try {
            $config = require config_path('itam.php');
            $this->assertFalse($config['demo_mode']);
            $this->assertFalse($config['allow_self_registration']);
        } finally {
            if ($previousDemo !== false) {
                putenv("ITFLEET_DEMO_MODE={$previousDemo}");
                $_ENV['ITFLEET_DEMO_MODE'] = $previousEnvDemo ?? $previousDemo;
                $_SERVER['ITFLEET_DEMO_MODE'] = $previousServerDemo ?? $previousDemo;
            }
            if ($previousReg !== false) {
                putenv("ITFLEET_ALLOW_SELF_REGISTRATION={$previousReg}");
                $_ENV['ITFLEET_ALLOW_SELF_REGISTRATION'] = $previousReg;
                $_SERVER['ITFLEET_ALLOW_SELF_REGISTRATION'] = $previousReg;
            }
        }
    }
}
