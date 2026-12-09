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
        Schema::table('devices', function (Blueprint $table) {
            $table->string('asset_uuid', 36)->nullable()->unique()->after('id');
            $table->foreignId('stockroom_id')->nullable()->after('location')->constrained('stockrooms')->nullOnDelete();
            $table->date('eol_date')->nullable()->after('warranty_expiry');
            $table->date('eos_date')->nullable()->after('eol_date');
            $table->timestamp('last_seen_at')->nullable()->after('lifecycle_stage');
            $table->timestamp('last_audited_at')->nullable()->after('last_seen_at');
            $table->string('sanitization_certificate', 255)->nullable()->after('last_audited_at');
            $table->string('loss_incident_id', 100)->nullable()->after('sanitization_certificate');
            $table->string('discovery_source', 50)->nullable()->after('loss_incident_id');
            $table->json('reconciliation_metadata')->nullable()->after('discovery_source');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->string('region', 80)->nullable()->after('department');
        });

        Schema::table('employees', function (Blueprint $table) {
            $table->boolean('is_anonymized')->default(false)->after('notes');
            $table->timestamp('anonymized_at')->nullable()->after('is_anonymized');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->dropColumn(['is_anonymized', 'anonymized_at']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('region');
        });

        Schema::table('devices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('stockroom_id');
            $table->dropUnique(['asset_uuid']);
            $table->dropColumn([
                'asset_uuid',
                'eol_date',
                'eos_date',
                'last_seen_at',
                'last_audited_at',
                'sanitization_certificate',
                'loss_incident_id',
                'discovery_source',
                'reconciliation_metadata',
            ]);
        });
    }
};
