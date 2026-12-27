<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('users')) {
            DB::table('users')
                ->where('role', 'manager')
                ->update(['role' => 'admin']);
        }
    }

    public function down(): void
    {
        // Removed manager role cannot be restored automatically.
    }
};
