<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('role_profiles', function (Blueprint $table) {
            $table->json('workload_tags')->nullable()->after('portability_required');
        });
    }

    public function down(): void
    {
        Schema::table('role_profiles', function (Blueprint $table) {
            $table->dropColumn('workload_tags');
        });
    }
};
