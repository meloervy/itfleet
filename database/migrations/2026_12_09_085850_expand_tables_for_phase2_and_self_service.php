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
            $table->string('depreciation_method', 30)->default('straight_line')->after('depreciation_rate_percent');
            $table->unsignedSmallInteger('useful_life_years')->default(5)->after('depreciation_method');
            $table->decimal('salvage_value', 14, 2)->nullable()->after('useful_life_years');
            $table->boolean('is_stale')->default(false)->after('last_audited_at');
            $table->timestamp('flagged_stale_at')->nullable()->after('is_stale');
            $table->timestamp('last_attested_at')->nullable()->after('flagged_stale_at');
        });

        Schema::table('employees', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->unique()->after('id')->constrained('users')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });

        Schema::table('devices', function (Blueprint $table) {
            $table->dropColumn([
                'depreciation_method',
                'useful_life_years',
                'salvage_value',
                'is_stale',
                'flagged_stale_at',
                'last_attested_at',
            ]);
        });
    }
};
