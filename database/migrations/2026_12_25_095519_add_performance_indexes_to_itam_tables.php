<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('devices', function (Blueprint $table): void {
            $table->index(['stockroom_id', 'status'], 'devices_stockroom_status_index');
        });

        Schema::table('assignments', function (Blueprint $table): void {
            $table->index(['employee_id', 'unassigned_at'], 'assignments_employee_unassigned_index');
            $table->index(['device_id', 'unassigned_at'], 'assignments_device_unassigned_index');
        });

        Schema::table('maintenance_logs', function (Blueprint $table): void {
            $table->index(['device_id', 'status'], 'maintenance_logs_device_status_index');
        });

        Schema::table('purchase_order_items', function (Blueprint $table): void {
            $table->index('purchase_order_id', 'purchase_order_items_po_id_index');
        });

        Schema::table('consumable_transactions', function (Blueprint $table): void {
            $table->index(['consumable_id', 'created_at'], 'consumable_transactions_consumable_created_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('consumable_transactions', function (Blueprint $table): void {
            $table->dropIndex('consumable_transactions_consumable_created_index');
        });

        Schema::table('purchase_order_items', function (Blueprint $table): void {
            $table->dropIndex('purchase_order_items_po_id_index');
        });

        Schema::table('maintenance_logs', function (Blueprint $table): void {
            $table->dropIndex('maintenance_logs_device_status_index');
        });

        Schema::table('assignments', function (Blueprint $table): void {
            $table->dropIndex('assignments_device_unassigned_index');
            $table->dropIndex('assignments_employee_unassigned_index');
        });

        Schema::table('devices', function (Blueprint $table): void {
            $table->dropIndex('devices_stockroom_status_index');
        });
    }
};
