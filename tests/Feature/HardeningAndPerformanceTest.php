<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Device;
use App\Models\Employee;
use App\Models\User;
use App\Support\CsvSanitizer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class HardeningAndPerformanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_security_headers_are_attached_to_web_and_api_responses(): void
    {
        $web = $this->get('/login');
        $web->assertOk();
        $web->assertHeader('X-Content-Type-Options', 'nosniff');
        $web->assertHeader('X-Frame-Options', 'DENY');
        $web->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $web->assertHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
        $web->assertHeaderMissing('Strict-Transport-Security');

        $https = $this->get('https://localhost/login');
        $https->assertOk();
        $https->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

        $api = $this->getJson('/api/v1/openapi.json');
        $api->assertOk();
        $api->assertHeader('X-Content-Type-Options', 'nosniff');
        $api->assertHeader('X-Frame-Options', 'DENY');
    }

    public function test_last_active_admin_cannot_self_delete_while_non_last_user_can_with_audit_and_token_revocation(): void
    {
        $soleAdmin = User::factory()->create(['role' => UserRole::Admin, 'is_active' => true]);

        $blocked = $this->actingAs($soleAdmin)
            ->from('/profile')
            ->delete('/profile', ['password' => 'password']);

        $blocked->assertRedirect('/profile');
        $blocked->assertSessionHas('error');
        $this->assertNotNull($soleAdmin->fresh());

        $viewer = User::factory()->viewer()->create(['is_active' => true]);
        $viewer->createToken('test-token', ['assets:read']);
        $this->assertSame(1, $viewer->tokens()->count());

        $deleted = $this->actingAs($viewer)
            ->delete('/profile', ['password' => 'password']);

        $deleted->assertRedirect('/');
        $this->assertGuest();
        $this->assertNull($viewer->fresh());
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertTrue(
            AuditLog::where('action', 'user.self_deleted')
                ->where('subject_id', $viewer->id)
                ->exists()
        );
    }

    public function test_auth_sensitive_and_ai_routes_are_rate_limited_and_history_is_capped(): void
    {
        RateLimiter::clear(md5('auth-sensitive'));

        for ($i = 0; $i < 10; $i++) {
            $resp = $this->post('/forgot-password', ['email' => 'ratecheck@example.com']);
            $this->assertNotSame(429, $resp->getStatusCode());
        }
        $this->post('/forgot-password', ['email' => 'ratecheck@example.com'])->assertStatus(429);

        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $this->actingAs($admin)->postJson('/fleet-assistant/query', [
            'prompt' => 'Hello',
            'history' => [
                ['role' => 'user', 'content' => str_repeat('a', 8001)],
            ],
        ])->assertStatus(422)->assertJsonValidationErrors(['history.0.content']);

        for ($i = 0; $i < 29; $i++) {
            $resp = $this->actingAs($admin)->postJson('/fleet-assistant/query', []);
            $this->assertSame(422, $resp->getStatusCode());
        }
        $this->actingAs($admin)->postJson('/fleet-assistant/query', [])->assertStatus(429);
    }

    public function test_employee_csv_import_rejects_files_exceeding_row_limit(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $lines = ['name,department'];
        for ($i = 1; $i <= 2001; $i++) {
            $lines[] = "Employee {$i},Engineering";
        }
        $file = UploadedFile::fake()->createWithContent('employees.csv', implode("\n", $lines));

        $response = $this->actingAs($admin)
            ->from('/employees')
            ->post('/employees/import/csv', ['file' => $file]);

        $response->assertRedirect('/employees');
        $response->assertSessionHas('error', 'CSV import exceeds the maximum limit of 2,000 rows per upload.');
        $this->assertDatabaseCount('employees', 0);
    }

    public function test_csv_sanitizer_neutralizes_formula_prefixes_and_preserves_safe_values(): void
    {
        $this->assertSame("'=SUM(A1:A2)", CsvSanitizer::cell('=SUM(A1:A2)'));
        $this->assertSame("'+cmd|' /C calc'!A0", CsvSanitizer::cell("+cmd|' /C calc'!A0"));
        $this->assertSame("'-1+1", CsvSanitizer::cell('-1+1'));
        $this->assertSame("'@mention", CsvSanitizer::cell('@mention'));
        $this->assertSame("'\ttab", CsvSanitizer::cell("\ttab"));
        $this->assertSame("'\rret", CsvSanitizer::cell("\rret"));
        $this->assertSame('ThinkPad T14', CsvSanitizer::cell('ThinkPad T14'));
        $this->assertSame('', CsvSanitizer::cell(null));
    }

    public function test_employees_index_populates_compute_first_active_assignment_without_lazy_loading(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $employee = Employee::create(['name' => 'Alex Rivera', 'department' => 'Engineering']);

        $laptop = Device::create([
            'asset_tag' => 'IT-LAP-001',
            'device_type' => 'laptop',
            'brand' => 'Apple',
            'model' => 'MacBook Pro 14',
            'cpu' => 'M3 Pro',
            'cpu_tier' => 'high',
            'ram_gb' => 18,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'year_acquired' => 2024,
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
            'condition' => 'good',
        ]);

        $monitor = Device::create([
            'asset_tag' => 'IT-MON-001',
            'device_type' => 'monitor',
            'brand' => 'Dell',
            'model' => 'U2723QE',
            'cpu' => 'N/A',
            'cpu_tier' => 'low',
            'ram_gb' => 0,
            'storage_type' => 'SSD',
            'storage_gb' => 0,
            'year_acquired' => 2024,
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
            'condition' => 'good',
        ]);

        Assignment::create([
            'device_id' => $laptop->id,
            'employee_id' => $employee->id,
            'assigned_at' => now()->subDays(5),
            'assignment_source' => 'manual_override',
        ]);

        Assignment::create([
            'device_id' => $monitor->id,
            'employee_id' => $employee->id,
            'assigned_at' => now()->subDay(),
            'assignment_source' => 'manual_override',
        ]);

        $response = $this->actingAs($admin)->get('/employees');
        $response->assertOk();
        $response->assertInertia(fn ($page) => $page
            ->component('Employees/Index')
            ->where('employees.data.0.active_assignment.device.asset_tag', 'IT-LAP-001')
            ->has('employees.data.0.active_assignments', 2)
            ->where('stats.total', 1)
            ->where('stats.assigned', 1)
            ->where('stats.unassigned', 0)
        );
    }
}
