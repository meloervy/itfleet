<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\RoleProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class DatabaseExplorerAndAssistantTest extends TestCase
{
    use RefreshDatabase;

    public function test_database_studio_enforces_admin_only_rbac(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $viewer = User::factory()->create(['role' => UserRole::Viewer]);
        $tech = User::factory()->create(['role' => UserRole::Technician]);

        $this->get(route('database.index'))->assertRedirect(route('login'));
        $this->actingAs($viewer)->get(route('database.index'))->assertForbidden();
        $this->actingAs($tech)->get(route('database.index'))->assertForbidden();

        $this->actingAs($viewer)
            ->postJson(route('database.query'), ['sql' => 'SELECT id FROM users'])
            ->assertForbidden();

        $this->actingAs($admin)
            ->get(route('database.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/DatabaseExplorer')
                ->has('tables')
                ->has('starterQueries')
            );
    }

    public function test_database_studio_supports_table_filtering_sorting_masking_and_audited_crud(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin, 'name' => 'Root Admin']);

        // 1. Sensitive columns on users are masked.
        $usersRes = $this->actingAs($admin)
            ->getJson(route('database.table', ['table' => 'users']))
            ->assertOk();

        $rows = $usersRes->json('data.rows');
        $this->assertNotEmpty($rows);
        $this->assertSame('••••••••', $rows[0]['password']);

        // 2. Insert a new employee row via GUI CRUD endpoint.
        $createRes = $this->actingAs($admin)
            ->postJson(route('database.rows.store', ['table' => 'employees']), [
                'values' => [
                    'name' => 'Studio Inserted Staff',
                    'department' => 'Engineering',
                    'location' => 'Makati HQ',
                    'is_anonymized' => '0',
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('success', true);

        $newId = $createRes->json('result.id');
        $this->assertNotNull($newId);

        $this->assertDatabaseHas('employees', [
            'id' => $newId,
            'name' => 'Studio Inserted Staff',
            'department' => 'Engineering',
        ]);

        // 3. Filter table by column.
        $filterRes = $this->actingAs($admin)
            ->getJson(route('database.table', [
                'table' => 'employees',
                'filter_column' => 'department',
                'filter_operator' => '=',
                'filter_value' => 'Engineering',
            ]))
            ->assertOk();

        $this->assertSame(1, $filterRes->json('data.pagination.total'));

        // 4. Update row via GUI CRUD endpoint.
        $this->actingAs($admin)
            ->putJson(route('database.rows.update', ['table' => 'employees', 'rowId' => (string) $newId]), [
                'values' => [
                    'department' => 'Media Production',
                ],
            ])
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseHas('employees', [
            'id' => $newId,
            'department' => 'Media Production',
        ]);

        // 5. Delete row via GUI CRUD endpoint.
        $this->actingAs($admin)
            ->deleteJson(route('database.rows.destroy', ['table' => 'employees', 'rowId' => (string) $newId]))
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('employees', ['id' => $newId]);

        // 6. All 3 CRUD actions were recorded in immutable audit_logs.
        $this->assertDatabaseHas('audit_logs', ['category' => 'database', 'action' => 'database.row_created']);
        $this->assertDatabaseHas('audit_logs', ['category' => 'database', 'action' => 'database.row_updated']);
        $this->assertDatabaseHas('audit_logs', ['category' => 'database', 'action' => 'database.row_deleted']);

        // 7. Protected audit_logs table is strictly read-only.
        $this->actingAs($admin)
            ->postJson(route('database.rows.store', ['table' => 'audit_logs']), [
                'values' => ['summary' => 'Tamper attempt'],
            ])
            ->assertStatus(422);
    }

    public function test_sql_terminal_executes_guarded_reads_and_writes_while_blocking_unsafe_sql(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $emp = Employee::create([
            'name' => 'SQL Target Employee',
            'department' => 'Finance',
            'location' => 'Cebu',
        ]);

        // SELECT works in Read-Only mode & masks password column.
        $selectRes = $this->actingAs($admin)
            ->postJson(route('database.query'), [
                'sql' => 'SELECT id, name, password FROM users LIMIT 5',
                'allow_mutations' => false,
            ])
            ->assertOk()
            ->assertJsonPath('statement_type', 'read');

        $this->assertSame('••••••••', $selectRes->json('rows.0.password'));

        // UPDATE rejected when Write Mode is OFF.
        $this->actingAs($admin)
            ->postJson(route('database.query'), [
                'sql' => "UPDATE employees SET department = 'IT' WHERE id = {$emp->id}",
                'allow_mutations' => false,
            ])
            ->assertStatus(422);

        // UPDATE without WHERE rejected even when Write Mode is ON.
        $this->actingAs($admin)
            ->postJson(route('database.query'), [
                'sql' => "UPDATE employees SET department = 'IT'",
                'allow_mutations' => true,
            ])
            ->assertStatus(422);

        // DDL / DROP / stacked queries / audit_logs mutation ALWAYS rejected.
        foreach ([
            'DROP TABLE employees',
            'TRUNCATE TABLE employees',
            'SELECT 1; DELETE FROM employees WHERE id = 1',
            'DELETE FROM audit_logs WHERE id = 1',
        ] as $dangerousSql) {
            $this->actingAs($admin)
                ->postJson(route('database.query'), [
                    'sql' => $dangerousSql,
                    'allow_mutations' => true,
                ])
                ->assertStatus(422);
        }

        // Valid guarded UPDATE with WHERE succeeds when Write Mode is ON and writes AuditLog.
        $this->actingAs($admin)
            ->postJson(route('database.query'), [
                'sql' => "UPDATE employees SET department = 'Operations' WHERE id = {$emp->id}",
                'allow_mutations' => true,
            ])
            ->assertOk()
            ->assertJsonPath('statement_type', 'write')
            ->assertJsonPath('affected_rows', 1);

        $this->assertDatabaseHas('employees', [
            'id' => $emp->id,
            'department' => 'Operations',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'category' => 'database',
            'action' => 'database.sql_executed',
        ]);
    }

    public function test_fleet_assistant_handles_instant_slash_commands_and_peer_swap_queries(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);

        $clerkRole = RoleProfile::create([
            'name' => 'Basic Clerk',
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

        $entryDesktop = Device::create([
            'asset_tag' => 'BOT-ENTRY-01',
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
        ]);

        $workstation = Device::create([
            'asset_tag' => 'BOT-WRK-02',
            'device_type' => 'desktop',
            'brand' => 'Dell',
            'model' => 'Precision 7960',
            'cpu' => 'Intel Xeon W7',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu' => 'RTX 4090',
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'purchase_cost' => 220000.00,
            'condition' => 'excellent',
            'status' => 'assigned',
        ]);

        $editor = Employee::create(['name' => 'Maya Editor', 'department' => 'Media', 'role_profile_id' => $editorRole->id]);
        $clerk = Employee::create(['name' => 'Ben Clerk', 'department' => 'Admin', 'role_profile_id' => $clerkRole->id]);

        Assignment::create(['device_id' => $entryDesktop->id, 'employee_id' => $editor->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);
        Assignment::create(['device_id' => $workstation->id, 'employee_id' => $clerk->id, 'assigned_at' => now(), 'assignment_source' => 'manual_override']);

        // Instant /swaps slash command
        $swapsRes = $this->actingAs($admin)
            ->postJson(route('fleet-assistant.query'), [
                'prompt' => '/swaps',
            ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('source', 'local_db_engine');

        $this->assertStringContainsString('Recommended Fleet Swaps', (string) $swapsRes->json('answer'));
        $this->assertStringContainsString('Maya Editor', (string) $swapsRes->json('answer'));

        // Instant /help slash command
        $helpRes = $this->actingAs($admin)
            ->postJson(route('fleet-assistant.query'), [
                'prompt' => '/help',
            ])
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertStringContainsString('/swaps', (string) $helpRes->json('answer'));
        $this->assertStringContainsString('/admin/database', (string) $helpRes->json('answer'));
    }
}
