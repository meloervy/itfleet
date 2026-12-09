<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Device;
use App\Models\Employee;
use App\Models\PurchaseOrder;
use App\Models\SoftwareLicense;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EnterpriseItamModulesTest extends TestCase
{
    use RefreshDatabase;

    private function createSampleDevice(array $overrides = []): Device
    {
        return Device::create(array_merge([
            'asset_tag' => 'IT-ENT-'.fake()->unique()->numberBetween(1000, 9999),
            'device_type' => 'laptop',
            'brand' => 'Lenovo',
            'model' => 'ThinkPad T14 Gen 5',
            'cpu' => 'Intel Core Ultra 7',
            'cpu_tier' => 'high',
            'ram_gb' => 16,
            'storage_type' => 'SSD',
            'storage_gb' => 512,
            'gpu_tier' => 'integrated',
            'year_acquired' => 2025,
            'condition' => 'excellent',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ], $overrides));
    }

    public function test_global_quick_search_returns_grouped_results_and_redacts_financials_for_technician(): void
    {
        $admin = User::factory()->admin()->create();
        $tech = User::factory()->technician()->create();

        $this->createSampleDevice([
            'asset_tag' => 'LAP-SEARCH-01',
            'brand' => 'Apple',
            'model' => 'MacBook Pro Quantum',
        ]);

        Employee::create([
            'name' => 'Quantum Operator',
            'department' => 'Engineering',
        ]);

        SoftwareLicense::create([
            'name' => 'Quantum CAD Suite',
            'vendor' => 'Quantum Corp',
            'category' => 'design',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 10,
            'cost_per_seat' => 5000,
            'status' => 'active',
        ]);

        $vendor = Vendor::create([
            'name' => 'Quantum Systems PH',
            'code' => 'VND-QTM',
            'category' => 'hardware',
            'status' => 'preferred',
        ]);

        PurchaseOrder::create([
            'po_number' => 'PO-2026-9001',
            'vendor_id' => $vendor->id,
            'title' => 'Quantum Workstation Batch',
            'status' => 'ordered',
            'total_amount' => 250000.00,
        ]);

        $adminResponse = $this->actingAs($admin)->getJson('/search/quick?q=Quantum');
        $adminResponse->assertOk()
            ->assertJsonCount(1, 'results.devices')
            ->assertJsonCount(1, 'results.employees')
            ->assertJsonCount(1, 'results.licenses')
            ->assertJsonCount(1, 'results.vendors')
            ->assertJsonCount(1, 'results.purchase_orders');

        $this->assertStringContainsString('250,000.00', $adminResponse->json('results.purchase_orders.0.subtitle'));

        $techResponse = $this->actingAs($tech)->getJson('/search/quick?q=Quantum');
        $techResponse->assertOk();
        $this->assertStringNotContainsString('250,000.00', $techResponse->json('results.purchase_orders.0.subtitle'));
    }

    public function test_custody_checkout_and_checkin_workflow_updates_lifecycle_and_audit_log(): void
    {
        $manager = User::factory()->manager()->create();
        $viewer = User::factory()->viewer()->create();
        $device = $this->createSampleDevice(['asset_tag' => 'LAP-CUST-01']);
        $employee = Employee::create([
            'name' => 'Elena Santos',
            'department' => 'Product Engineering',
        ]);

        // Viewer cannot check out
        $this->actingAs($viewer)
            ->post('/custody/checkout', [
                'device_id' => $device->id,
                'employee_id' => $employee->id,
                'checkout_condition' => 'excellent',
            ])
            ->assertForbidden();

        // Manager checks out device with loaner return date and accessories
        $dueDate = now()->addDays(10)->toDateString();
        $this->actingAs($manager)
            ->post('/custody/checkout', [
                'device_id' => $device->id,
                'employee_id' => $employee->id,
                'checkout_condition' => 'excellent',
                'expected_return_at' => $dueDate,
                'accessories' => ['Power Adapter / Charger', 'USB-C / Thunderbolt Dock'],
                'checkout_notes' => 'Signed custody handoff.',
            ])
            ->assertRedirect();

        $device->refresh();
        $this->assertSame('assigned', $device->status);
        $this->assertSame('deployment', $device->lifecycle_stage);

        $assignment = Assignment::where('device_id', $device->id)->whereNull('unassigned_at')->firstOrFail();
        $this->assertSame($manager->id, $assignment->checked_out_by_user_id);
        $this->assertSame(['Power Adapter / Charger', 'USB-C / Thunderbolt Dock'], $assignment->accessories);

        $this->assertDatabaseHas('audit_logs', [
            'category' => 'custody',
            'action' => 'custody.checked_out',
            'subject_type' => 'Device',
            'subject_id' => $device->id,
        ]);

        // Manager checks in device routed to maintenance
        $this->actingAs($manager)
            ->post("/custody/{$assignment->id}/checkin", [
                'checkin_condition' => 'needs_repair',
                'return_destination' => 'in_repair',
                'checkin_notes' => 'Trackpad requires calibration.',
            ])
            ->assertRedirect();

        $device->refresh();
        $assignment->refresh();
        $this->assertNotNull($assignment->unassigned_at);
        $this->assertSame($manager->id, $assignment->checked_in_by_user_id);
        $this->assertSame('in_repair', $device->status);
        $this->assertSame('maintenance', $device->lifecycle_stage);

        $this->assertDatabaseHas('audit_logs', [
            'category' => 'custody',
            'action' => 'custody.checked_in',
            'subject_type' => 'Device',
            'subject_id' => $device->id,
        ]);
    }

    public function test_procurement_vendor_po_workflow_and_receiving_into_inventory(): void
    {
        $admin = User::factory()->admin()->create();
        $tech = User::factory()->technician()->create();

        // Create vendor
        $this->actingAs($admin)->post('/vendors', [
            'name' => 'Apex Hardware Distributors',
            'code' => 'VND-APEX',
            'category' => 'hardware',
            'contact_name' => 'Luis Cruz',
            'contact_email' => 'luis@apex.test',
            'contract_sla' => 'NBD Onsite',
            'payment_terms' => 'Net 30',
            'status' => 'preferred',
        ])->assertRedirect();

        $vendor = Vendor::where('code', 'VND-APEX')->firstOrFail();

        // Create PO with hardware + software line items
        $this->actingAs($admin)->post('/purchase-orders', [
            'vendor_id' => $vendor->id,
            'title' => 'New Hire Equipment & Software Batch',
            'department' => 'Engineering',
            'status' => 'submitted',
            'items' => [
                [
                    'item_type' => 'hardware',
                    'device_type' => 'laptop',
                    'brand' => 'Dell',
                    'model' => 'Latitude 7450',
                    'quantity' => 2,
                    'unit_cost' => 80000,
                    'warranty_months' => 36,
                ],
                [
                    'item_type' => 'software',
                    'brand' => 'JetBrains',
                    'model' => 'JetBrains All Products Pack',
                    'quantity' => 5,
                    'unit_cost' => 12000,
                    'warranty_months' => 12,
                ],
            ],
        ])->assertRedirect();

        $po = PurchaseOrder::with('items')->firstOrFail();
        $this->assertEquals(220000.00, $po->total_amount);

        // Cannot delete vendor while linked to PO
        $this->actingAs($admin)->delete("/vendors/{$vendor->id}")->assertRedirect();
        $this->assertDatabaseHas('vendors', ['id' => $vendor->id]);

        // Technician sees redacted financials & cannot mutate
        $this->actingAs($tech)->get('/procurement')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Procurement/Index')
                ->where('stats.financials_restricted', true)
                ->where('stats.total_po_spend', null)
            );
        $this->actingAs($tech)->post("/purchase-orders/{$po->id}/status", ['status' => 'approved'])->assertForbidden();

        // Approve -> Order -> Receive into live inventory
        $this->actingAs($admin)->post("/purchase-orders/{$po->id}/status", ['status' => 'approved'])->assertRedirect();
        $this->actingAs($admin)->post("/purchase-orders/{$po->id}/status", ['status' => 'ordered'])->assertRedirect();
        $this->actingAs($admin)->post("/purchase-orders/{$po->id}/receive", [
            'location' => 'Makati HQ Stockroom',
        ])->assertRedirect();

        $po->refresh();
        $this->assertSame('received', $po->status);
        $this->assertNotNull($po->received_at);
        $this->assertSame(2, Device::where('brand', 'Dell')->where('model', 'Latitude 7450')->count());
        $this->assertDatabaseHas('software_licenses', [
            'name' => 'JetBrains All Products Pack',
            'total_seats' => 5,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'procurement',
            'action' => 'po.received',
            'subject_type' => 'PurchaseOrder',
            'subject_id' => $po->id,
        ]);
    }

    public function test_audit_log_index_and_csv_export_enforce_rbac(): void
    {
        $admin = User::factory()->admin()->create();
        $auditor = User::factory()->viewer()->create();
        $tech = User::factory()->technician()->create();

        AuditLog::create([
            'user_id' => $admin->id,
            'actor_name' => $admin->name,
            'actor_role' => 'admin',
            'category' => 'rbac',
            'action' => 'user.created',
            'summary' => 'Provisioned compliance test operator',
            'created_at' => now(),
        ]);

        $this->actingAs($auditor)
            ->get('/audit-logs?category=rbac')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('AuditLogs/Index')
                ->has('logs.data', 1)
            );

        $this->actingAs($auditor)
            ->get('/audit-logs/export/csv')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8');

        $this->actingAs($tech)
            ->get('/audit-logs/export/csv')
            ->assertForbidden();
    }

    public function test_rbac_user_management_enforces_admin_only_and_safety_guards(): void
    {
        $admin = User::factory()->admin()->create();
        $manager = User::factory()->manager()->create();

        // Non-admins blocked
        $this->actingAs($manager)->get('/admin/users')->assertForbidden();

        // Admin creates a new technician user
        $this->actingAs($admin)->post('/admin/users', [
            'name' => 'Carlo Tech',
            'email' => 'carlo.tech@itfleet.test',
            'role' => 'technician',
            'department' => 'Hardware Support',
            'job_title' => 'Support Engineer',
            'password' => 'SecurePass123!',
            'password_confirmation' => 'SecurePass123!',
        ])->assertRedirect();

        $created = User::where('email', 'carlo.tech@itfleet.test')->firstOrFail();
        $this->assertTrue($created->is_active);

        // Admin cannot demote or deactivate themselves (also last admin)
        $this->actingAs($admin)->put("/admin/users/{$admin->id}", [
            'name' => $admin->name,
            'email' => $admin->email,
            'role' => 'viewer',
        ])->assertRedirect();
        $this->assertSame('admin', $admin->fresh()->role->value);

        $this->actingAs($admin)->post("/admin/users/{$admin->id}/toggle-active")->assertRedirect();
        $this->assertTrue($admin->fresh()->is_active);

        // Admin deactivates created user -> deactivated user cannot log in
        $this->actingAs($admin)->post("/admin/users/{$created->id}/toggle-active")->assertRedirect();
        $this->assertFalse($created->fresh()->is_active);

        $this->post('/logout');
        $loginResponse = $this->post('/login', [
            'email' => 'carlo.tech@itfleet.test',
            'password' => 'SecurePass123!',
        ]);
        $loginResponse->assertSessionHasErrors('email');
        $this->assertGuest();

        // Admin deletes created user cleanly
        $this->actingAs($admin)->delete("/admin/users/{$created->id}")->assertRedirect();
        $this->assertDatabaseMissing('users', ['id' => $created->id]);
        $this->assertDatabaseHas('audit_logs', [
            'category' => 'rbac',
            'action' => 'user.deleted',
        ]);
    }
}
