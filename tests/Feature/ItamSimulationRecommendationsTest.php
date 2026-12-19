<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Models\MaintenanceLog;
use App\Models\PurchaseOrder;
use App\Models\Stockroom;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ItamSimulationRecommendationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_maintenance_audit_log_includes_type_and_title(): void
    {
        $admin = User::factory()->admin()->create();
        $device = Device::create([
            'asset_tag' => 'MAINT-001',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        $this->actingAs($admin);

        $log = MaintenanceLog::create([
            'device_id' => $device->id,
            'type' => 'repair',
            'title' => 'Flickering screen',
            'description' => 'Display cable issue',
            'cost' => 180.00,
            'started_at' => now(),
            'status' => 'in_progress',
        ]);

        $log->update(['status' => 'completed']);

        $audit = AuditLog::where('action', 'maintenance.updated')
            ->where('subject_id', $log->id)
            ->latest('id')
            ->first();

        $this->assertNotNull($audit);
        $this->assertStringContainsString('Repair · Flickering screen', $audit->summary);
        $this->assertStringNotContainsString('()', $audit->summary);
    }

    public function test_receiving_purchase_order_links_stockroom_and_captures_serials_and_barcodes(): void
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

        $vendor = Vendor::create([
            'name' => 'TechSource PH',
            'code' => 'VND-TECH',
            'category' => 'var',
            'status' => 'active',
        ]);

        $order = PurchaseOrder::create([
            'po_number' => 'PO-2026-8001',
            'vendor_id' => $vendor->id,
            'title' => 'Latitude Intake',
            'status' => 'approved',
        ]);

        $item = $order->items()->create([
            'item_type' => 'hardware',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'quantity' => 2,
            'received_quantity' => 0,
            'unit_cost' => 60000,
            'warranty_months' => 36,
        ]);

        $response = $this->actingAs($admin)->post(route('purchase-orders.receive', $order), [
            'stockroom_id' => $stockroom->id,
            'location' => 'Manila HQ - Floor 2',
            'quantities' => [(string) $item->id => 2],
            'serials' => [(string) $item->id => ['DL5440-101', 'DL5440-102']],
            'barcodes' => [(string) $item->id => ['BC-101', 'BC-102']],
        ]);

        $response->assertRedirect();
        $response->assertSessionHasNoErrors();

        $this->assertDatabaseHas('devices', [
            'serial_number' => 'DL5440-101',
            'barcode' => 'BC-101',
            'stockroom_id' => $stockroom->id,
            'location' => 'Manila HQ - Floor 2',
        ]);
        $this->assertDatabaseHas('devices', [
            'serial_number' => 'DL5440-102',
            'barcode' => 'BC-102',
            'stockroom_id' => $stockroom->id,
        ]);
    }

    public function test_receiving_purchase_order_rejects_duplicate_serial_number(): void
    {
        $admin = User::factory()->admin()->create();
        Device::create([
            'asset_tag' => 'EXISTING-01',
            'serial_number' => 'DUP-SERIAL-99',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'year_acquired' => 2025,
            'condition' => 'excellent',
            'status' => 'available',
            'lifecycle_stage' => 'acquisition',
        ]);

        $vendor = Vendor::create([
            'name' => 'TechSource PH',
            'code' => 'VND-TECH-DUP',
            'category' => 'var',
            'status' => 'active',
        ]);

        $order = PurchaseOrder::create([
            'po_number' => 'PO-2026-8002',
            'vendor_id' => $vendor->id,
            'title' => 'Duplicate Serial Check',
            'status' => 'approved',
        ]);

        $item = $order->items()->create([
            'item_type' => 'hardware',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'quantity' => 1,
            'received_quantity' => 0,
            'unit_cost' => 60000,
            'warranty_months' => 36,
        ]);

        $response = $this->actingAs($admin)->post(route('purchase-orders.receive', $order), [
            'quantities' => [(string) $item->id => 1],
            'serials' => [(string) $item->id => ['DUP-SERIAL-99']],
        ]);

        $response->assertSessionHasErrors("serials.{$item->id}.0");
        $this->assertSame(0, $item->fresh()->received_quantity);
    }

    public function test_retire_records_reason_sanitization_certificate_and_notes_in_lifecycle_event(): void
    {
        $admin = User::factory()->admin()->create();
        $device = Device::create([
            'asset_tag' => 'RET-001',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'year_acquired' => 2022,
            'condition' => 'fair',
            'status' => 'available',
            'lifecycle_stage' => 'reclaimed',
        ]);

        $response = $this->actingAs($admin)->post(route('devices.retire', $device->id), [
            'reason' => 'hardware_failure',
            'sanitization_certificate' => 'NIST-800-88-2026-099',
            'notes' => 'Swollen battery beyond economical repair.',
        ]);

        $response->assertRedirect();
        $response->assertSessionHasNoErrors();

        $device->refresh();
        $this->assertSame('retired', $device->status);
        $this->assertSame('retirement', $device->lifecycle_stage);
        $this->assertSame('NIST-800-88-2026-099', $device->sanitization_certificate);

        $event = LifecycleEvent::where('device_id', $device->id)
            ->where('to_stage', 'retirement')
            ->latest('id')
            ->first();

        $this->assertNotNull($event);
        $this->assertStringContainsString('Hardware Failure', $event->notes);
        $this->assertStringContainsString('NIST-800-88-2026-099', $event->notes);
        $this->assertStringContainsString('Swollen battery beyond economical repair.', $event->notes);
    }

    public function test_custody_receipt_pdf_downloads_for_admin_and_forbids_employee(): void
    {
        $admin = User::factory()->admin()->create();
        $employeeUser = User::factory()->create(['role' => 'employee']);

        $employee = Employee::create([
            'name' => 'Maya Santos',
            'department' => 'Engineering',
        ]);

        $device = Device::create([
            'asset_tag' => 'CUST-LAP-01',
            'serial_number' => 'SN-CUST-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'year_acquired' => 2026,
            'condition' => 'excellent',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
        ]);

        $assignment = Assignment::create([
            'device_id' => $device->id,
            'employee_id' => $employee->id,
            'assigned_at' => now(),
            'checkout_condition' => 'excellent',
            'accessories' => ['Power Adapter / Charger'],
            'checked_out_by_user_id' => $admin->id,
            'assignment_source' => 'custody_hub',
        ]);

        $this->actingAs($employeeUser)
            ->get(route('custody.receipt', $assignment))
            ->assertForbidden();

        $pdfResponse = $this->actingAs($admin)
            ->get(route('custody.receipt', $assignment));

        $pdfResponse->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pdfResponse->headers->get('content-type'));
    }

    public function test_offboarding_resignation_sets_offboarded_at_while_hardware_upgrade_does_not(): void
    {
        $admin = User::factory()->admin()->create();

        $departing = Employee::create([
            'name' => 'Carlos Resigning',
            'department' => 'Finance',
        ]);
        $upgrading = Employee::create([
            'name' => 'Alex Upgrading',
            'department' => 'Engineering',
        ]);

        $devA = Device::create([
            'asset_tag' => 'OFF-EMP-01',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
        ]);
        $devB = Device::create([
            'asset_tag' => 'OFF-EMP-02',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'Latitude 5440',
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
        ]);

        Assignment::create([
            'device_id' => $devA->id,
            'employee_id' => $departing->id,
            'assigned_at' => now()->subMonth(),
            'assignment_source' => 'custody_hub',
        ]);
        Assignment::create([
            'device_id' => $devB->id,
            'employee_id' => $upgrading->id,
            'assigned_at' => now()->subMonth(),
            'assignment_source' => 'custody_hub',
        ]);

        $this->actingAs($admin)->post(route('employees.offboard', $departing->id), [
            'reason' => 'resignation',
            'condition' => 'good',
            'wipe_confirmed' => true,
            'revoke_licenses' => true,
        ])->assertRedirect();

        $this->actingAs($admin)->post(route('employees.offboard', $upgrading->id), [
            'reason' => 'hardware_upgrade',
            'condition' => 'good',
            'wipe_confirmed' => true,
            'revoke_licenses' => false,
        ])->assertRedirect();

        $this->assertNotNull($departing->fresh()->offboarded_at);
        $this->assertNull($upgrading->fresh()->offboarded_at);
    }
}
