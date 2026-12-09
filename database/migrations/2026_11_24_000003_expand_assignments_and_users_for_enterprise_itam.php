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
        Schema::table('assignments', function (Blueprint $table) {
            $table->foreignId('checked_out_by_user_id')->nullable()->after('assignment_source')->constrained('users')->nullOnDelete();
            $table->foreignId('checked_in_by_user_id')->nullable()->after('checked_out_by_user_id')->constrained('users')->nullOnDelete();
            $table->date('expected_return_at')->nullable()->after('unassigned_at')->index();
            $table->string('checkout_condition', 30)->nullable()->after('checked_in_by_user_id');
            $table->string('checkin_condition', 30)->nullable()->after('checkout_condition');
            $table->json('accessories')->nullable()->after('checkin_condition');
            $table->text('checkout_notes')->nullable()->after('accessories');
            $table->text('checkin_notes')->nullable()->after('checkout_notes');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_active')->default(true)->after('role')->index();
            $table->timestamp('last_login_at')->nullable()->after('remember_token');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('assignments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('checked_out_by_user_id');
            $table->dropConstrainedForeignId('checked_in_by_user_id');
            $table->dropColumn([
                'expected_return_at',
                'checkout_condition',
                'checkin_condition',
                'accessories',
                'checkout_notes',
                'checkin_notes',
            ]);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['is_active', 'last_login_at']);
        });
    }
};
