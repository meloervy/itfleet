<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $driver = DB::getDriverName();

        Schema::create('onboarding_kits', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150)->unique();
            $table->foreignId('role_profile_id')->nullable()->constrained('role_profiles')->nullOnDelete();
            $table->text('description')->nullable();
            $table->boolean('include_compute_device')->default(true);
            $table->json('accessory_device_types')->nullable();
            $table->json('software_license_ids')->nullable();
            $table->json('consumable_items')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::table('software_licenses', function (Blueprint $table) {
            $table->string('allocation_model', 30)->default('per_user')->after('license_type')->index();
        });

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('DROP INDEX IF EXISTS software_license_assignments_active_unique');
        }

        Schema::table('software_license_assignments', function (Blueprint $table) {
            $table->foreignId('employee_id')->nullable()->change();
            $table->foreignId('device_id')->nullable()->after('employee_id')->constrained('devices')->cascadeOnDelete();
            $table->index(['device_id', 'revoked_at']);
        });

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS software_license_assignments_active_unique ON software_license_assignments (software_license_id, employee_id) WHERE revoked_at IS NULL AND employee_id IS NOT NULL');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS software_license_assignments_active_device_unique ON software_license_assignments (software_license_id, device_id) WHERE revoked_at IS NULL AND device_id IS NOT NULL');
        }

        Schema::create('stockroom_audits', function (Blueprint $table) {
            $table->id();
            $table->string('audit_code', 40)->unique();
            $table->foreignId('stockroom_id')->constrained('stockrooms')->cascadeOnDelete();
            $table->foreignId('conducted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 25)->default('in_progress')->index();
            $table->unsignedInteger('expected_count')->default(0);
            $table->unsignedInteger('verified_count')->default(0);
            $table->unsignedInteger('missing_count')->default(0);
            $table->unsignedInteger('unexpected_count')->default(0);
            $table->unsignedInteger('custody_mismatch_count')->default(0);
            $table->text('notes')->nullable();
            $table->timestamp('started_at');
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('stockroom_audit_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('stockroom_audit_id')->constrained('stockroom_audits')->cascadeOnDelete();
            $table->foreignId('device_id')->nullable()->constrained('devices')->nullOnDelete();
            $table->string('scanned_identifier', 120);
            $table->string('result', 30)->index();
            $table->unsignedBigInteger('expected_stockroom_id')->nullable();
            $table->string('device_status_at_scan', 30)->nullable();
            $table->boolean('reconciled')->default(false);
            $table->string('notes', 500)->nullable();
            $table->timestamp('scanned_at')->nullable();
            $table->timestamps();
        });

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS stockroom_audit_items_unique_device ON stockroom_audit_items (stockroom_audit_id, device_id) WHERE device_id IS NOT NULL');
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $driver = DB::getDriverName();

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('DROP INDEX IF EXISTS stockroom_audit_items_unique_device');
        }

        Schema::dropIfExists('stockroom_audit_items');
        Schema::dropIfExists('stockroom_audits');

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('DROP INDEX IF EXISTS software_license_assignments_active_device_unique');
            DB::statement('DROP INDEX IF EXISTS software_license_assignments_active_unique');
        }

        Schema::table('software_license_assignments', function (Blueprint $table) {
            $table->dropIndex(['device_id', 'revoked_at']);
            $table->dropConstrainedForeignId('device_id');
            $table->foreignId('employee_id')->nullable(false)->change();
        });

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS software_license_assignments_active_unique ON software_license_assignments (software_license_id, employee_id) WHERE revoked_at IS NULL');
        }

        Schema::table('software_licenses', function (Blueprint $table) {
            $table->dropIndex(['allocation_model']);
            $table->dropColumn('allocation_model');
        });

        Schema::dropIfExists('onboarding_kits');
    }
};
