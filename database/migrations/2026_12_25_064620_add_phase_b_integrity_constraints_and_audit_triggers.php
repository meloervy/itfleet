<?php

use App\Models\AuditLog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $driver = DB::getDriverName();

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS assignments_active_device_unique ON assignments (device_id) WHERE unassigned_at IS NULL');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS software_license_assignments_active_unique ON software_license_assignments (software_license_id, employee_id) WHERE revoked_at IS NULL');
            DB::statement("CREATE UNIQUE INDEX IF NOT EXISTS devices_barcode_unique ON devices (barcode) WHERE barcode IS NOT NULL AND barcode != ''");
        }

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            AuditLog::installImmutabilityTriggers();
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $driver = DB::getDriverName();

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            AuditLog::dropImmutabilityTriggers();
        }

        if (in_array($driver, ['sqlite', 'pgsql'], true)) {
            DB::statement('DROP INDEX IF EXISTS assignments_active_device_unique');
            DB::statement('DROP INDEX IF EXISTS software_license_assignments_active_unique');
            DB::statement('DROP INDEX IF EXISTS devices_barcode_unique');
        }
    }
};
