<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Models\RoleProfile;
use App\Models\User;
use App\Services\MatchingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class FleetRebalanceAndWorkloadTest extends TestCase
{
    use RefreshDatabase;

    private MatchingService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new MatchingService;
    }

    public function test_deterministic_workload_engine_derives_specs_from_tags_and_text_without_ai(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        // Tag-based derivation: Video Editing
        $videoRes = $this->actingAs($admin)
            ->postJson(route('match.derive-workload'), [
                'workload_tags' => ['video_editing_hd'],
            ])
            ->assertOk();

        $videoRes->assertJsonPath('requirements.min_cpu_tier', 'high')
            ->assertJsonPath('requirements.min_ram_gb', 32)
            ->assertJsonPath('requirements.min_storage_gb', 1024)
            ->assertJsonPath('requirements.requires_gpu', true)
            ->assertJsonPath('requirements.min_gpu_tier', 'dedicated-entry')
            ->assertJsonPath('requirements.weight_profile', 'creative')
            ->assertJsonPath('requirements.source', 'deterministic_workload_engine');

        // Multi-tag aggregation: Basic Office + Field Mobile
        $mobileClerkRes = $this->actingAs($admin)
            ->postJson(route('match.derive-workload'), [
                'workload_tags' => ['office_suite', 'field_mobile'],
            ])
            ->assertOk();

        $mobileClerkRes->assertJsonPath('requirements.min_cpu_tier', 'entry')
            ->assertJsonPath('requirements.min_ram_gb', 8)
            ->assertJsonPath('requirements.portability_required', true)
            ->assertJsonPath('requirements.weight_profile', 'mobile_sales');

        // Free-form text deterministic keyword inference (zero LLM API calls)
        $textRes = $this->actingAs($admin)
            ->postJson(route('match.derive-workload'), [
                'raw_input' => '4K Premiere Pro video editor also running Blender 3D rendering on fixed desk',
            ])
            ->assertOk();

        $textRes->assertJsonPath('requirements.min_cpu_tier', 'workstation')
            ->assertJsonPath('requirements.min_ram_gb', 32)
            ->assertJsonPath('requirements.requires_gpu', true)
            ->assertJsonPath('requirements.min_gpu_tier', 'dedicated-high')
            ->assertJsonPath('requirements.portability_required', false)
            ->assertJsonPath('requirements.weight_profile', 'creative');

        // RoleProfile persists workload_tags cleanly
        $this->actingAs($admin)
            ->post(route('role-profiles.store'), [
                'name' => 'Creative Editor Baseline',
                'min_cpu_tier' => 'high',
                'min_ram_gb' => 32,
                'min_storage_gb' => 1024,
                'requires_gpu' => true,
                'min_gpu_tier' => 'dedicated-entry',
                'portability_required' => false,
                'workload_tags' => ['video_editing_hd', 'graphic_design_2d'],
                'description' => 'Premiere Pro and Photoshop daily workflow',
            ])
            ->assertRedirect(route('role-profiles.index'));

        $profile = RoleProfile::where('name', 'Creative Editor Baseline')->firstOrFail();
        $this->assertSame(['video_editing_hd', 'graphic_design_2d'], $profile->workload_tags);

        $derivedReqs = $this->service->requirementsFromRoleProfile($profile);
        $this->assertSame('creative', $derivedReqs['weight_profile']);
    }

    public function test_hungarian_optimizer_detects_and_atomically_executes_3_way_rotation_cycle_with_zero_stockroom(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $clerkRole = RoleProfile::create([
            'name' => 'Basic Office Clerk',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'portability_required' => false,
            'workload_tags' => ['office_suite'],
        ]);

        $devRole = RoleProfile::create([
            'name' => 'Mobile Software Engineer',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 16,
            'min_storage_gb' => 512,
            'requires_gpu' => false,
            'portability_required' => true,
            'workload_tags' => ['web_app_dev'],
        ]);

        $editorRole = RoleProfile::create([
            'name' => '4K Video Editor',
            'min_cpu_tier' => 'workstation',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-high',
            'portability_required' => false,
            'workload_tags' => ['video_editing_hd', 'motion_3d_cad'],
        ]);

        $entryDesktop = Device::create([
            'asset_tag' => 'ROT-ENTRY-01',
            'device_type' => 'desktop',
            'brand' => 'HP',
            'model' => 'ProDesk 400',
            'cpu' => 'Intel Core i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'gpu_tier' => 'none',
            'year_acquired' => 2024,
            'purchase_cost' => 26000.00,
            'condition' => 'good',
            'status' => 'assigned',
            'location' => 'Manila HQ',
        ]);

        $devLaptop = Device::create([
            'asset_tag' => 'ROT-DEVLAP-02',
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
            'purchase_cost' => 98000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
            'location' => 'Manila HQ',
        ]);

        $workstation = Device::create([
            'asset_tag' => 'ROT-WRK-03',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'Precision 7960',
            'cpu' => 'Intel Xeon W7',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu' => 'NVIDIA RTX 4090',
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'purchase_cost' => 235000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
            'location' => 'Manila HQ',
        ]);

        // Misassigned 3-way ring: Clerk -> Workstation, Dev -> Entry Desktop, Editor -> Dev Laptop
        $clerk = Employee::create(['name' => 'Clerk A', 'department' => 'Admin', 'role_profile_id' => $clerkRole->id, 'location' => 'Manila HQ']);
        $dev = Employee::create(['name' => 'Engineer B', 'department' => 'Engineering', 'role_profile_id' => $devRole->id, 'location' => 'Manila HQ']);
        $editor = Employee::create(['name' => 'Editor C', 'department' => 'Creative', 'role_profile_id' => $editorRole->id, 'location' => 'Manila HQ']);

        Assignment::create(['device_id' => $workstation->id, 'employee_id' => $clerk->id, 'assigned_at' => now()->subDays(5), 'assignment_source' => 'manual_override']);
        Assignment::create(['device_id' => $entryDesktop->id, 'employee_id' => $dev->id, 'assigned_at' => now()->subDays(5), 'assignment_source' => 'manual_override']);
        Assignment::create(['device_id' => $devLaptop->id, 'employee_id' => $editor->id, 'assigned_at' => now()->subDays(5), 'assignment_source' => 'manual_override']);

        // Confirm 0 stockroom units exist.
        $this->assertSame(0, Device::available()->count());

        $plan = $this->service->optimizeFleet();

        $this->assertSame(3, $plan['mismatches_before']);
        $this->assertSame(0, $plan['mismatches_after']);
        $this->assertSame(1, $plan['chains_count']);
        $this->assertSame(1, $plan['rotation_cycles_count']);

        $chain = $plan['chains'][0];
        $this->assertSame('rotation_cycle', $chain['type']);
        $this->assertSame(3, $chain['moves_count']);
        $this->assertSame(0, $chain['stockroom_units_used']);
        $this->assertNull($chain['released_to_stockroom']);

        // Verify /mismatches Inertia page receives rebalancePlan.
        $this->actingAs($admin)
            ->get(route('mismatches.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Mismatches/Index')
                ->where('rebalancePlan.rotation_cycles_count', 1)
                ->has('rebalancePlan.chains', 1)
            );

        // Execute the 3-way rotation atomically via POST /match/rebalance-chain.
        $movesPayload = array_map(fn (array $m): array => [
            'employee_id' => $m['employee_id'],
            'to_device_id' => $m['to_device_id'],
        ], $chain['moves']);

        $this->actingAs($admin)
            ->post(route('match.rebalance-chain'), ['moves' => $movesPayload])
            ->assertRedirect(route('mismatches.index'))
            ->assertSessionHas('success');

        // All 3 employees now hold their exact optimal hardware!
        $this->assertDatabaseHas('assignments', ['employee_id' => $clerk->id, 'device_id' => $entryDesktop->id, 'unassigned_at' => null]);
        $this->assertDatabaseHas('assignments', ['employee_id' => $dev->id, 'device_id' => $devLaptop->id, 'unassigned_at' => null]);
        $this->assertDatabaseHas('assignments', ['employee_id' => $editor->id, 'device_id' => $workstation->id, 'unassigned_at' => null]);

        $this->assertSame(3, LifecycleEvent::whereIn('device_id', [$entryDesktop->id, $devLaptop->id, $workstation->id])->count());
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'custody',
            'action' => 'custody.fleet_rebalance_executed',
        ]);

        // Zero mismatches remain after rotation.
        $this->assertEmpty($this->service->detectMismatches());
    }

    public function test_optimizer_does_not_churn_already_aligned_fleet(): void
    {
        $clerkRole = RoleProfile::create([
            'name' => 'Clerk',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'portability_required' => false,
        ]);

        $d1 = Device::create([
            'asset_tag' => 'ALN-01',
            'device_type' => 'desktop',
            'brand' => 'HP',
            'model' => 'ProDesk',
            'cpu' => 'Intel Core i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'gpu_tier' => 'none',
            'year_acquired' => 2024,
            'condition' => 'good',
            'status' => 'assigned',
        ]);

        $d2 = Device::create([
            'asset_tag' => 'ALN-02',
            'device_type' => 'desktop',
            'brand' => 'Lenovo',
            'model' => 'ThinkCentre',
            'cpu' => 'Intel Core i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'gpu_tier' => 'none',
            'year_acquired' => 2024,
            'condition' => 'excellent',
            'status' => 'assigned',
        ]);

        $e1 = Employee::create(['name' => 'Aligned One', 'department' => 'Ops', 'role_profile_id' => $clerkRole->id]);
        $e2 = Employee::create(['name' => 'Aligned Two', 'department' => 'Ops', 'role_profile_id' => $clerkRole->id]);

        Assignment::create(['device_id' => $d1->id, 'employee_id' => $e1->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);
        Assignment::create(['device_id' => $d2->id, 'employee_id' => $e2->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);

        $plan = $this->service->optimizeFleet();

        $this->assertSame(0, $plan['chains_count']);
        $this->assertSame(0, $plan['total_moves']);
    }

    public function test_rebalance_chain_executes_open_bridge_cascade_and_reclaims_tail_device(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $clerkRole = RoleProfile::create([
            'name' => 'Office Staff',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'portability_required' => false,
        ]);

        $editorRole = RoleProfile::create([
            'name' => 'Video Editor',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-high',
            'portability_required' => false,
        ]);

        $stockEntry = Device::create([
            'asset_tag' => 'CAS-STK-01',
            'device_type' => 'desktop',
            'brand' => 'HP',
            'model' => 'ProDesk 400',
            'cpu' => 'Intel Core i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'gpu_tier' => 'none',
            'year_acquired' => 2025,
            'condition' => 'excellent',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        $workstation = Device::create([
            'asset_tag' => 'CAS-WRK-02',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'Precision 7960',
            'cpu' => 'Intel Xeon',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu' => 'RTX 4090',
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'purchase_cost' => 200000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
        ]);

        $oldWeakLaptop = Device::create([
            'asset_tag' => 'CAS-OLD-03',
            'device_type' => 'laptop',
            'brand' => 'Acer',
            'model' => 'Extensa 15',
            'cpu' => 'Intel Core i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'HDD',
            'storage_gb' => 500,
            'gpu_tier' => 'none',
            'year_acquired' => 2020,
            'condition' => 'fair',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
        ]);

        $clerk = Employee::create(['name' => 'Clerk Cascade', 'department' => 'Admin', 'role_profile_id' => $clerkRole->id]);
        $editor = Employee::create(['name' => 'Editor Cascade', 'department' => 'Media', 'role_profile_id' => $editorRole->id]);

        Assignment::create(['device_id' => $workstation->id, 'employee_id' => $clerk->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);
        Assignment::create(['device_id' => $oldWeakLaptop->id, 'employee_id' => $editor->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);

        $this->actingAs($admin)
            ->postJson(route('match.rebalance-chain'), [
                'moves' => [
                    ['employee_id' => $clerk->id, 'to_device_id' => $stockEntry->id],
                    ['employee_id' => $editor->id, 'to_device_id' => $workstation->id],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('moves_count', 2);

        $this->assertDatabaseHas('assignments', ['employee_id' => $clerk->id, 'device_id' => $stockEntry->id, 'unassigned_at' => null]);
        $this->assertDatabaseHas('assignments', ['employee_id' => $editor->id, 'device_id' => $workstation->id, 'unassigned_at' => null]);

        // Tail device is automatically reclaimed to stockroom!
        $oldWeakLaptop->refresh();
        $this->assertSame('available', $oldWeakLaptop->status);
        $this->assertSame('reclaimed', $oldWeakLaptop->lifecycle_stage);
    }

    public function test_rebalance_chain_enforces_authorization_and_prevents_stealing_uninvolved_devices(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $viewer = User::factory()->create(['role' => UserRole::Viewer]);

        $devA = Device::create([
            'asset_tag' => 'SEC-A',
            'device_type' => 'desktop',
            'brand' => 'HP',
            'model' => 'ProDesk',
            'cpu' => 'i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'gpu_tier' => 'none',
            'year_acquired' => 2024,
            'condition' => 'good',
            'status' => 'assigned',
        ]);

        $devB = Device::create([
            'asset_tag' => 'SEC-B',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'Precision',
            'cpu' => 'Xeon',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'condition' => 'excellent',
            'status' => 'assigned',
        ]);

        $empA = Employee::create(['name' => 'Emp One', 'department' => 'Ops']);
        $empB = Employee::create(['name' => 'Uninvolved Owner', 'department' => 'Ops']);

        Assignment::create(['device_id' => $devA->id, 'employee_id' => $empA->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);
        Assignment::create(['device_id' => $devB->id, 'employee_id' => $empB->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);

        // Unauthenticated -> 401
        $this->postJson(route('match.rebalance-chain'), [
            'moves' => [['employee_id' => $empA->id, 'to_device_id' => $devB->id]],
        ])->assertUnauthorized();

        // Viewer -> 403
        $this->actingAs($viewer)
            ->postJson(route('match.rebalance-chain'), [
                'moves' => [['employee_id' => $empA->id, 'to_device_id' => $devB->id]],
            ])
            ->assertForbidden();

        // Admin attempting to assign devB (held by uninvolved empB) to empA -> 422
        $this->actingAs($admin)
            ->postJson(route('match.rebalance-chain'), [
                'moves' => [['employee_id' => $empA->id, 'to_device_id' => $devB->id]],
            ])
            ->assertStatus(422);

        // Duplicate target device -> 422
        $this->actingAs($admin)
            ->postJson(route('match.rebalance-chain'), [
                'moves' => [
                    ['employee_id' => $empA->id, 'to_device_id' => $devB->id],
                    ['employee_id' => $empB->id, 'to_device_id' => $devB->id],
                ],
            ])
            ->assertStatus(422);
    }
}
