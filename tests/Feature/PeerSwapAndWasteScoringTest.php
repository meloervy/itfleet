<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Models\RoleProfile;
use App\Models\User;
use App\Services\Matching\DeviceScoringEngine;
use App\Services\MatchingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PeerSwapAndWasteScoringTest extends TestCase
{
    use RefreshDatabase;

    private MatchingService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new MatchingService;
    }

    public function test_waste_index_catches_basic_app_user_on_high_end_laptop_without_flagging_normal_engineering_headroom(): void
    {
        $clerkRole = RoleProfile::create([
            'name' => 'Basic Office Clerk',
            'department' => 'Administration',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'portability_required' => false,
        ]);

        $engineerRole = RoleProfile::create([
            'name' => 'Software Engineer',
            'department' => 'Engineering',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 16,
            'min_storage_gb' => 512,
            'requires_gpu' => false,
            'portability_required' => true,
        ]);

        $highEndLaptop = Device::create([
            'asset_tag' => 'LAP-HIGH-01',
            'device_type' => 'laptop',
            'brand' => 'Apple',
            'model' => 'MacBook Pro 16',
            'cpu' => 'Apple M3 Pro',
            'cpu_tier' => 'high',
            'ram_gb' => 32,
            'storage_type' => 'SSD',
            'storage_gb' => 1024,
            'gpu' => 'Integrated 18-core',
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'purchase_cost' => 145000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
            'location' => 'Makati HQ',
        ]);

        $engLaptop = Device::create([
            'asset_tag' => 'LAP-ENG-01',
            'device_type' => 'laptop',
            'brand' => 'Lenovo',
            'model' => 'ThinkPad P1',
            'cpu' => 'Intel Core i9',
            'cpu_tier' => 'high',
            'ram_gb' => 32,
            'storage_type' => 'SSD',
            'storage_gb' => 1024,
            'gpu' => 'NVIDIA RTX 3000',
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'purchase_cost' => 155000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
            'location' => 'Makati HQ',
        ]);

        $clerk = Employee::create([
            'name' => 'Basic App User',
            'department' => 'Administration',
            'role_profile_id' => $clerkRole->id,
            'location' => 'Makati HQ',
        ]);

        $engineer = Employee::create([
            'name' => 'Lead Engineer',
            'department' => 'Engineering',
            'role_profile_id' => $engineerRole->id,
            'location' => 'Makati HQ',
        ]);

        Assignment::create([
            'device_id' => $highEndLaptop->id,
            'employee_id' => $clerk->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        Assignment::create([
            'device_id' => $engLaptop->id,
            'employee_id' => $engineer->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        $clerkEval = $this->service->evaluateDevice($highEndLaptop, [
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => false,
        ]);

        // Legacy composite score stays >= 0.65 (0.695), yet waste_index clearly flags over-provisioning.
        $this->assertGreaterThanOrEqual(DeviceScoringEngine::MATCH_THRESHOLD, $clerkEval['score']);
        $this->assertGreaterThanOrEqual(DeviceScoringEngine::OVERPROVISION_WASTE_THRESHOLD, $clerkEval['waste_index']);
        $this->assertTrue($clerkEval['is_mismatch']);
        $this->assertSame('over-provisioned', $clerkEval['mismatch_classification']);
        $this->assertGreaterThan(100000.0, $clerkEval['surplus_value_php']);

        $mismatches = $this->service->detectMismatches();
        $this->assertCount(1, $mismatches);
        $this->assertSame($clerk->id, $mismatches[0]['employee']->id);
        $this->assertSame('over-provisioned', $mismatches[0]['classification']);
        $this->assertGreaterThanOrEqual(0.50, $mismatches[0]['waste_index']);
    }

    public function test_hdd_storage_penalizes_heavy_workloads_but_not_entry_roles(): void
    {
        $hddDevice = Device::create([
            'asset_tag' => 'DSK-HDD-01',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'OptiPlex 7000',
            'cpu' => 'Intel Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 32,
            'storage_type' => 'HDD',
            'storage_gb' => 1024,
            'gpu' => 'NVIDIA RTX 3060',
            'gpu_tier' => 'dedicated-entry',
            'year_acquired' => 2024,
            'condition' => 'good',
            'status' => 'available',
        ]);

        $ssdDevice = Device::create([
            'asset_tag' => 'DSK-SSD-01',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'OptiPlex 7000',
            'cpu' => 'Intel Core i7',
            'cpu_tier' => 'high',
            'ram_gb' => 32,
            'storage_type' => 'SSD',
            'storage_gb' => 1024,
            'gpu' => 'NVIDIA RTX 3060',
            'gpu_tier' => 'dedicated-entry',
            'year_acquired' => 2024,
            'condition' => 'good',
            'status' => 'available',
        ]);

        $videoRequirements = [
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-entry',
            'portability_required' => false,
        ];

        $hddEval = $this->service->evaluateDevice($hddDevice, $videoRequirements);
        $ssdEval = $this->service->evaluateDevice($ssdDevice, $videoRequirements);

        $this->assertLessThan($ssdEval['subscores']['storage'], $hddEval['subscores']['storage']);
        $this->assertTrue($hddEval['subscore_audit']['storage']['hdd_bottleneck']);
        $this->assertGreaterThan(0.0, $hddEval['deficit_score']);
        $this->assertStringContainsString('HDD', $hddEval['rationale']);

        $entryHdd = Device::create([
            'asset_tag' => 'DSK-ENTRY-HDD',
            'device_type' => 'desktop',
            'brand' => 'HP',
            'model' => 'ProDesk 400',
            'cpu' => 'Intel Core i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'HDD',
            'storage_gb' => 500,
            'gpu_tier' => 'none',
            'year_acquired' => 2024,
            'condition' => 'good',
            'status' => 'available',
        ]);

        $entryEval = $this->service->evaluateDevice($entryHdd, [
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => false,
        ]);

        $this->assertFalse($entryEval['subscore_audit']['storage']['hdd_bottleneck']);
        $this->assertEquals(0.0, $entryEval['deficit_score']);
    }

    public function test_direct_peer_swap_detected_with_zero_idle_stockroom_devices(): void
    {
        $clerkRole = RoleProfile::create([
            'name' => 'Admin Clerk',
            'department' => 'Admin',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'portability_required' => false,
        ]);

        $editorRole = RoleProfile::create([
            'name' => 'Video Editor',
            'department' => 'Creative',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-high',
            'portability_required' => false,
        ]);

        $entryDesktop = Device::create([
            'asset_tag' => 'DSK-BASIC-01',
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
            'purchase_cost' => 28000.00,
            'condition' => 'good',
            'status' => 'assigned',
            'location' => 'BGC Studio',
        ]);

        $editingRig = Device::create([
            'asset_tag' => 'WRK-EDIT-01',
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
            'purchase_cost' => 220000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
            'location' => 'BGC Studio',
        ]);

        $editor = Employee::create([
            'name' => 'Alex Video Editor',
            'department' => 'Creative',
            'role_profile_id' => $editorRole->id,
            'location' => 'BGC Studio',
        ]);

        $clerk = Employee::create([
            'name' => 'Pat Basic Clerk',
            'department' => 'Admin',
            'role_profile_id' => $clerkRole->id,
            'location' => 'BGC Studio',
        ]);

        Assignment::create([
            'device_id' => $entryDesktop->id,
            'employee_id' => $editor->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        Assignment::create([
            'device_id' => $editingRig->id,
            'employee_id' => $clerk->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        // Zero stockroom devices exist in the database.
        $this->assertSame(0, Device::available()->count());

        $peerSwaps = $this->service->findPeerSwaps();

        $this->assertCount(1, $peerSwaps);
        $swap = $peerSwaps[0];

        $this->assertSame($editor->id, $swap['employee_a']['id']);
        $this->assertSame($entryDesktop->id, $swap['device_a']['id']);
        $this->assertSame($clerk->id, $swap['employee_b']['id']);
        $this->assertSame($editingRig->id, $swap['device_b']['id']);
        $this->assertGreaterThan(0.5, $swap['deficit_reduction']);
        $this->assertGreaterThan(0.5, $swap['waste_reduction']);
        $this->assertEquals(220000.00, $swap['capex_saved_php']);
        $this->assertTrue($swap['same_location']);
        $this->assertGreaterThanOrEqual(0.80, $swap['feasibility_score']);
    }

    public function test_non_beneficial_or_donor_degrading_peer_swaps_are_rejected(): void
    {
        $engRole = RoleProfile::create([
            'name' => 'Senior Developer',
            'department' => 'Engineering',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => false,
            'portability_required' => true,
        ]);

        $editorRole = RoleProfile::create([
            'name' => 'Video Editor',
            'department' => 'Media',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-high',
            'portability_required' => false,
        ]);

        // Entry machine on Video Editor cannot satisfy Senior Developer (would degrade donor!).
        $entryLaptop = Device::create([
            'asset_tag' => 'LAP-ENTRY-99',
            'device_type' => 'laptop',
            'brand' => 'Acer',
            'model' => 'Aspire 3',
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

        $highGpuLaptop = Device::create([
            'asset_tag' => 'LAP-GPU-99',
            'device_type' => 'laptop',
            'brand' => 'ASUS',
            'model' => 'ProArt 16',
            'cpu' => 'AMD Ryzen 9',
            'cpu_tier' => 'high',
            'ram_gb' => 32,
            'storage_type' => 'SSD',
            'storage_gb' => 1024,
            'gpu' => 'NVIDIA RTX 4070',
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'condition' => 'excellent',
            'status' => 'assigned',
        ]);

        $editor = Employee::create([
            'name' => 'Underprovisioned Editor',
            'department' => 'Media',
            'role_profile_id' => $editorRole->id,
        ]);

        $dev = Employee::create([
            'name' => 'Protected Senior Dev',
            'department' => 'Engineering',
            'role_profile_id' => $engRole->id,
        ]);

        Assignment::create([
            'device_id' => $entryLaptop->id,
            'employee_id' => $editor->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        Assignment::create([
            'device_id' => $highGpuLaptop->id,
            'employee_id' => $dev->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        $this->assertEmpty($this->service->findPeerSwaps());
    }

    public function test_admin_can_atomically_execute_peer_swap_and_clear_mismatches(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $clerkRole = RoleProfile::create([
            'name' => 'Office Staff',
            'department' => 'Admin',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'portability_required' => false,
        ]);

        $editorRole = RoleProfile::create([
            'name' => 'Video Editor',
            'department' => 'Creative',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-high',
            'portability_required' => false,
        ]);

        $entryDesktop = Device::create([
            'asset_tag' => 'DSK-SWAP-A',
            'device_type' => 'desktop',
            'brand' => 'Lenovo',
            'model' => 'ThinkCentre M70',
            'cpu' => 'Intel Core i3',
            'cpu_tier' => 'entry',
            'ram_gb' => 8,
            'storage_type' => 'SSD',
            'storage_gb' => 256,
            'gpu_tier' => 'none',
            'year_acquired' => 2024,
            'purchase_cost' => 30000.00,
            'condition' => 'good',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
            'location' => 'Cebu Hub',
        ]);

        $workstation = Device::create([
            'asset_tag' => 'WRK-SWAP-B',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'Precision 5860',
            'cpu' => 'Intel Xeon W5',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu' => 'NVIDIA RTX 4080',
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'purchase_cost' => 210000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
            'location' => 'Cebu Hub',
        ]);

        $editor = Employee::create([
            'name' => 'Marco Editor',
            'department' => 'Creative',
            'role_profile_id' => $editorRole->id,
            'location' => 'Cebu Hub',
        ]);

        $clerk = Employee::create([
            'name' => 'Liza Admin',
            'department' => 'Admin',
            'role_profile_id' => $clerkRole->id,
            'location' => 'Cebu Hub',
        ]);

        $oldEditorAssignment = Assignment::create([
            'device_id' => $entryDesktop->id,
            'employee_id' => $editor->id,
            'assigned_at' => now()->subDays(10),
            'assignment_source' => 'manual_override',
        ]);

        $oldClerkAssignment = Assignment::create([
            'device_id' => $workstation->id,
            'employee_id' => $clerk->id,
            'assigned_at' => now()->subDays(10),
            'assignment_source' => 'manual_override',
        ]);

        // Verify /mismatches Inertia page exposes peerSwaps before execution.
        $this->actingAs($admin)
            ->get(route('mismatches.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Mismatches/Index')
                ->has('mismatches', 2)
                ->has('peerSwaps', 1)
            );

        // Verify /match/rank returns peer_swaps for focused employee.
        $rankResponse = $this->actingAs($admin)
            ->postJson(route('match.rank'), [
                'employee_id' => $editor->id,
                'requirements' => [
                    'min_cpu_tier' => 'high',
                    'min_ram_gb' => 32,
                    'min_storage_gb' => 1024,
                    'requires_gpu' => true,
                    'min_gpu_tier' => 'dedicated-high',
                    'portability_required' => false,
                ],
            ])
            ->assertOk();

        $this->assertCount(1, $rankResponse->json('peer_swaps'));

        // Execute atomic 2-way peer swap via POST /match/peer-swap.
        $this->actingAs($admin)
            ->post(route('match.peer-swap'), [
                'employee_a_id' => $editor->id,
                'device_a_id' => $entryDesktop->id,
                'employee_b_id' => $clerk->id,
                'device_b_id' => $workstation->id,
            ])
            ->assertRedirect(route('mismatches.index'))
            ->assertSessionHas('success');

        // Old assignments closed.
        $this->assertNotNull($oldEditorAssignment->fresh()->unassigned_at);
        $this->assertNotNull($oldClerkAssignment->fresh()->unassigned_at);

        // New assignments active with swapped ownership.
        $this->assertDatabaseHas('assignments', [
            'employee_id' => $editor->id,
            'device_id' => $workstation->id,
            'unassigned_at' => null,
            'assignment_source' => 'ai_recommended',
        ]);

        $this->assertDatabaseHas('assignments', [
            'employee_id' => $clerk->id,
            'device_id' => $entryDesktop->id,
            'unassigned_at' => null,
            'assignment_source' => 'ai_recommended',
        ]);

        // Lifecycle events & audit trail logged.
        $this->assertSame(2, LifecycleEvent::whereIn('device_id', [$entryDesktop->id, $workstation->id])->count());
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'custody',
            'action' => 'custody.peer_swap_executed',
        ]);

        // Mismatches are now completely resolved!
        $this->assertEmpty($this->service->detectMismatches());
    }

    public function test_peer_swap_enforces_authorization_and_rejects_invalid_states(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $viewer = User::factory()->create(['role' => UserRole::Viewer]);

        $deviceA = Device::create([
            'asset_tag' => 'DSK-GUARD-A',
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

        $deviceB = Device::create([
            'asset_tag' => 'DSK-GUARD-B',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'Precision',
            'cpu' => 'Intel Xeon',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'condition' => 'poor',
            'status' => 'assigned',
        ]);

        $empA = Employee::create(['name' => 'Emp A', 'department' => 'Ops']);
        $empB = Employee::create(['name' => 'Emp B', 'department' => 'Ops']);

        Assignment::create([
            'device_id' => $deviceA->id,
            'employee_id' => $empA->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        Assignment::create([
            'device_id' => $deviceB->id,
            'employee_id' => $empB->id,
            'assigned_at' => now(),
            'assignment_source' => 'manual_override',
        ]);

        // Unauthenticated rejected.
        $this->postJson(route('match.peer-swap'), [
            'employee_a_id' => $empA->id,
            'device_a_id' => $deviceA->id,
            'employee_b_id' => $empB->id,
            'device_b_id' => $deviceB->id,
        ])->assertUnauthorized();

        // Non-admin rejected.
        $this->actingAs($viewer)
            ->postJson(route('match.peer-swap'), [
                'employee_a_id' => $empA->id,
                'device_a_id' => $deviceA->id,
                'employee_b_id' => $empB->id,
                'device_b_id' => $deviceB->id,
            ])
            ->assertForbidden();

        // Self-swap rejected.
        $this->actingAs($admin)
            ->postJson(route('match.peer-swap'), [
                'employee_a_id' => $empA->id,
                'device_a_id' => $deviceA->id,
                'employee_b_id' => $empA->id,
                'device_b_id' => $deviceB->id,
            ])
            ->assertStatus(422);

        // Identical device rejected.
        $this->actingAs($admin)
            ->postJson(route('match.peer-swap'), [
                'employee_a_id' => $empA->id,
                'device_a_id' => $deviceA->id,
                'employee_b_id' => $empB->id,
                'device_b_id' => $deviceA->id,
            ])
            ->assertStatus(422);

        // Unhealthy ('poor') device rejected.
        $this->actingAs($admin)
            ->postJson(route('match.peer-swap'), [
                'employee_a_id' => $empA->id,
                'device_a_id' => $deviceA->id,
                'employee_b_id' => $empB->id,
                'device_b_id' => $deviceB->id,
            ])
            ->assertStatus(422);

        // Wrong owner rejected (even after fixing condition).
        $deviceB->update(['condition' => 'good']);
        $this->actingAs($admin)
            ->postJson(route('match.peer-swap'), [
                'employee_a_id' => $empA->id,
                'device_a_id' => $deviceB->id,
                'employee_b_id' => $empB->id,
                'device_b_id' => $deviceA->id,
            ])
            ->assertStatus(422);

        // Offboarded employee rejected.
        $empB->update(['offboarded_at' => now()]);
        $this->actingAs($admin)
            ->postJson(route('match.peer-swap'), [
                'employee_a_id' => $empA->id,
                'device_a_id' => $deviceA->id,
                'employee_b_id' => $empB->id,
                'device_b_id' => $deviceB->id,
            ])
            ->assertStatus(422);
    }
}
