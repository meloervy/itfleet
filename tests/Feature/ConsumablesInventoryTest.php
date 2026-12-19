<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Consumable;
use App\Models\ConsumableTransaction;
use App\Models\Employee;
use App\Models\Stockroom;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ConsumablesInventoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_create_consumable_with_auto_sku_and_initial_transaction(): void
    {
        $admin = User::factory()->admin()->create();
        $stockroom = Stockroom::create([
            'name' => 'HQ Central Depot',
            'code' => 'STK-HQ-01',
            'location' => 'Manila HQ - Floor 2',
            'region' => 'APAC',
            'min_stock_threshold' => 2,
            'is_active' => true,
        ]);

        $response = $this->actingAs($admin)->post(route('consumables.store'), [
            'name' => 'USB-C Charger 65W',
            'category' => 'charger',
            'brand' => 'Dell',
            'stockroom_id' => $stockroom->id,
            'qty_on_hand' => 5,
            'min_threshold' => 2,
            'unit_cost' => 1450.00,
        ]);

        $response->assertRedirect();
        $response->assertSessionHasNoErrors();

        $consumable = Consumable::where('name', 'USB-C Charger 65W')->first();
        $this->assertNotNull($consumable);
        $this->assertSame('CON-0001', $consumable->sku);
        $this->assertSame(5, $consumable->qty_on_hand);
        $this->assertSame($stockroom->id, $consumable->stockroom_id);

        $this->assertDatabaseHas('consumable_transactions', [
            'consumable_id' => $consumable->id,
            'type' => 'restock',
            'quantity_delta' => 5,
            'qty_after' => 5,
            'performed_by_user_id' => $admin->id,
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'consumable.created',
            'subject_id' => $consumable->id,
        ]);
    }

    public function test_quick_restock_and_issue_to_employee_update_quantities_and_logs(): void
    {
        $admin = User::factory()->admin()->create();
        $technician = User::factory()->technician()->create();
        $employee = Employee::create([
            'name' => 'Maya Santos',
            'department' => 'Engineering',
        ]);

        $consumable = Consumable::create([
            'sku' => 'CON-USBC-65W',
            'name' => 'USB-C Charger 65W',
            'category' => 'charger',
            'qty_on_hand' => 5,
            'min_threshold' => 2,
        ]);

        // Technician performs quick +1 restock
        $this->actingAs($technician)
            ->post(route('consumables.adjust', $consumable), [
                'type' => 'restock',
                'quantity' => 1,
            ])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertSame(6, $consumable->fresh()->qty_on_hand);

        // Admin issues 1 unit to Maya Santos (-1)
        $this->actingAs($admin)
            ->post(route('consumables.adjust', $consumable), [
                'type' => 'issue',
                'quantity' => 1,
                'employee_id' => $employee->id,
                'notes' => 'Onboarding charger kit',
            ])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertSame(5, $consumable->fresh()->qty_on_hand);

        $issueTx = ConsumableTransaction::where('consumable_id', $consumable->id)
            ->where('type', 'issue')
            ->latest('id')
            ->first();

        $this->assertNotNull($issueTx);
        $this->assertSame(-1, $issueTx->quantity_delta);
        $this->assertSame(5, $issueTx->qty_after);
        $this->assertSame($employee->id, $issueTx->employee_id);

        $this->assertTrue(
            AuditLog::where('action', 'consumable.issue')
                ->where('subject_id', $consumable->id)
                ->exists()
        );
    }

    public function test_issuing_more_than_qty_on_hand_is_rejected_with_validation_error(): void
    {
        $admin = User::factory()->admin()->create();
        $employee = Employee::create([
            'name' => 'Carlos Reyes',
            'department' => 'Finance',
        ]);

        $consumable = Consumable::create([
            'sku' => 'CON-DONGLE-01',
            'name' => 'USB-C to HDMI Dongle',
            'category' => 'dongle',
            'qty_on_hand' => 2,
            'min_threshold' => 1,
        ]);

        $response = $this->actingAs($admin)->post(route('consumables.adjust', $consumable), [
            'type' => 'issue',
            'quantity' => 3,
            'employee_id' => $employee->id,
        ]);

        $response->assertSessionHasErrors('quantity');
        $this->assertSame(2, $consumable->fresh()->qty_on_hand);
    }

    public function test_consumables_rbac_enforcement(): void
    {
        $technician = User::factory()->technician()->create();
        $viewer = User::factory()->viewer()->create();
        $employeeUser = User::factory()->create(['role' => 'employee']);

        $consumable = Consumable::create([
            'sku' => 'CON-MOUSE-01',
            'name' => 'Logitech MX Master 3S',
            'category' => 'mouse',
            'qty_on_hand' => 4,
            'min_threshold' => 2,
        ]);

        // Technician can view and adjust, but cannot create or delete
        $this->actingAs($technician)->get(route('consumables.index'))->assertOk();
        $this->actingAs($technician)->post(route('consumables.store'), [
            'name' => 'Blocked Item',
            'category' => 'cable',
            'qty_on_hand' => 1,
            'min_threshold' => 1,
        ])->assertForbidden();
        $this->actingAs($technician)->delete(route('consumables.destroy', $consumable))->assertForbidden();

        // Viewer and Employee cannot create or adjust
        $this->actingAs($viewer)->post(route('consumables.adjust', $consumable), [
            'type' => 'restock',
            'quantity' => 1,
        ])->assertForbidden();

        $this->actingAs($employeeUser)->post(route('consumables.adjust', $consumable), [
            'type' => 'restock',
            'quantity' => 1,
        ])->assertForbidden();
    }
}
