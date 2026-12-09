<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Employee;
use App\Models\MaintenanceLog;
use App\Models\SoftwareLicense;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardMetricsTest extends TestCase
{
    use RefreshDatabase;

    public function test_dashboard_renders_metrics_and_detects_mismatches_with_seeded_data(): void
    {
        $this->seed(DatabaseSeeder::class);
        $user = User::where('email', 'admin@itfleet.local')->first();

        $response = $this->actingAs($user)->get('/dashboard');
        $response->assertOk();

        $response->assertInertia(fn ($page) => $page
            ->component('Dashboard/Index')
            ->has('metrics')
            ->where('metrics.mismatch_count', 3)
            ->has('mismatches')
            ->has('recent_assignments')
            ->has('available_fleet')
        );
    }

    public function test_mismatches_index_renders_all_flagged_assignments(): void
    {
        $this->seed(DatabaseSeeder::class);
        $user = User::where('email', 'admin@itfleet.local')->first();

        $response = $this->actingAs($user)->get('/mismatches');
        $response->assertOk();

        $response->assertInertia(fn ($page) => $page
            ->component('Mismatches/Index')
            ->has('mismatches', 3)
            ->where('threshold', 0.65)
        );
    }

    public function test_dashboard_redacts_financial_metrics_for_technician_and_exposes_them_for_admin_and_auditor(): void
    {
        $this->seed(DatabaseSeeder::class);

        $admin = User::where('email', 'admin@itfleet.local')->firstOrFail();
        $auditor = User::where('email', 'auditor@itfleet.local')->firstOrFail();
        $technician = User::where('email', 'tech@itfleet.local')->firstOrFail();

        foreach ([$admin, $auditor] as $authorizedUser) {
            $response = $this->actingAs($authorizedUser)->get('/dashboard');
            $response->assertOk();
            $response->assertInertia(fn ($page) => $page
                ->component('Dashboard/Index')
                ->where('metrics.financials_restricted', false)
                ->whereNot('metrics.current_book_value', null)
                ->whereNot('metrics.total_acquisition_cost', null)
                ->whereNot('metrics.software_licenses.annual_software_spend', null)
            );
        }

        $techResponse = $this->actingAs($technician)->get('/dashboard');
        $techResponse->assertOk();
        $techResponse->assertInertia(fn ($page) => $page
            ->component('Dashboard/Index')
            ->where('metrics.financials_restricted', true)
            ->where('metrics.current_book_value', null)
            ->where('metrics.total_acquisition_cost', null)
            ->where('metrics.total_maintenance_spend', null)
            ->where('metrics.software_licenses.annual_software_spend', null)
        );
    }

    public function test_shared_navigation_counts_reflect_active_fleet_and_hide_from_guests(): void
    {
        $guestResponse = $this->get('/login');
        $guestResponse->assertOk();
        $guestResponse->assertInertia(fn ($page) => $page
            ->where('nav_counts', null)
        );

        $user = User::factory()->create(['role' => 'admin']);

        $activeDevice = Device::create([
            'asset_tag' => 'IT-NAV-001',
            'device_type' => 'laptop',
            'brand' => 'Lenovo',
            'model' => 'ThinkPad T14',
            'cpu' => 'Intel Core i5-1345U',
            'cpu_tier' => 'mid',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        Device::create([
            'asset_tag' => 'IT-NAV-002',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5420',
            'cpu' => 'Intel Core i5-1145G7',
            'cpu_tier' => 'mid',
            'ram_gb' => 8,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'year_acquired' => 2021,
            'condition' => 'retired',
            'status' => 'retired',
            'lifecycle_stage' => 'retirement',
        ]);

        Employee::create([
            'name' => 'Alex Rivera',
            'department' => 'Engineering',
        ]);

        MaintenanceLog::create([
            'device_id' => $activeDevice->id,
            'type' => 'repair',
            'title' => 'Battery replacement',
            'description' => 'Swapping degraded battery cell.',
            'status' => 'in_progress',
            'started_at' => now(),
        ]);

        MaintenanceLog::create([
            'device_id' => $activeDevice->id,
            'type' => 'inspection',
            'title' => 'Completed check',
            'description' => 'Routine diagnostic inspection passed.',
            'status' => 'completed',
            'started_at' => now()->subDays(5),
            'completed_at' => now()->subDays(4),
        ]);

        SoftwareLicense::create([
            'name' => 'Figma Enterprise',
            'vendor' => 'Figma',
            'category' => 'design',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 10,
            'cost_per_seat' => 450,
            'renewal_date' => now()->addDays(15),
            'status' => 'active',
        ]);

        SoftwareLicense::create([
            'name' => 'Slack Business+',
            'vendor' => 'Salesforce',
            'category' => 'collaboration',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 20,
            'cost_per_seat' => 150,
            'renewal_date' => now()->addDays(180),
            'status' => 'active',
        ]);

        SoftwareLicense::create([
            'name' => 'Legacy Tool',
            'vendor' => 'OldCo',
            'category' => 'productivity',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 5,
            'cost_per_seat' => 100,
            'renewal_date' => now()->subDays(2),
            'status' => 'cancelled',
        ]);

        $response = $this->actingAs($user)->get('/dashboard');
        $response->assertOk();
        $response->assertInertia(fn ($page) => $page
            ->where('nav_counts.active_devices', 1)
            ->where('nav_counts.open_maintenance', 1)
            ->where('nav_counts.license_alerts', 1)
            ->where('nav_counts.employees', 1)
        );
    }
}
