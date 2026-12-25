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
            $table->json('software_info')->nullable()->after('specifications');
            $table->json('system_status')->nullable()->after('software_info');
            $table->json('identification_info')->nullable()->after('system_status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            $table->dropColumn([
                'software_info',
                'system_status',
                'identification_info',
            ]);
        });
    }
};
