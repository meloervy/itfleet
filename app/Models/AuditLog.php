<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

class AuditLog extends Model
{
    use HasFactory;

    public const UPDATED_AT = null;

    public const CATEGORIES = [
        'asset',
        'custody',
        'procurement',
        'contract',
        'vendor',
        'license',
        'maintenance',
        'stockroom',
        'discovery',
        'gdpr',
        'rbac',
        'system',
    ];

    protected $fillable = [
        'user_id',
        'actor_name',
        'actor_role',
        'category',
        'action',
        'subject_type',
        'subject_id',
        'subject_label',
        'summary',
        'metadata',
        'ip_address',
        'created_at',
    ];

    protected $casts = [
        'metadata' => 'array',
        'created_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::updating(function (): never {
            throw new \LogicException('Audit logs are immutable and cannot be modified or deleted.');
        });

        static::deleting(function (): never {
            throw new \LogicException('Audit logs are immutable and cannot be modified or deleted.');
        });
    }

    public const SQLITE_UPDATE_TRIGGER = 'audit_logs_prevent_update';

    public const SQLITE_DELETE_TRIGGER = 'audit_logs_prevent_delete';

    public const PGSQL_TRIGGER_FUNCTION = 'audit_logs_reject_mutation';

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Install database engine-level triggers enforcing audit log immutability (SQLite and PostgreSQL).
     */
    public static function installImmutabilityTriggers(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'sqlite') {
            DB::statement('CREATE TRIGGER IF NOT EXISTS '.self::SQLITE_UPDATE_TRIGGER." BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be modified.'); END;");
            DB::statement('CREATE TRIGGER IF NOT EXISTS '.self::SQLITE_DELETE_TRIGGER." BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be deleted.'); END;");

            return;
        }

        if ($driver === 'pgsql') {
            DB::statement(
                'CREATE OR REPLACE FUNCTION '.self::PGSQL_TRIGGER_FUNCTION.'() RETURNS trigger AS $$ '
                ."BEGIN RAISE EXCEPTION 'Audit logs are immutable and cannot be modified or deleted.'; END; "
                .'$$ LANGUAGE plpgsql'
            );
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_UPDATE_TRIGGER.' ON audit_logs');
            DB::statement('CREATE TRIGGER '.self::SQLITE_UPDATE_TRIGGER.' BEFORE UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION '.self::PGSQL_TRIGGER_FUNCTION.'()');
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_DELETE_TRIGGER.' ON audit_logs');
            DB::statement('CREATE TRIGGER '.self::SQLITE_DELETE_TRIGGER.' BEFORE DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION '.self::PGSQL_TRIGGER_FUNCTION.'()');
        }
    }

    /**
     * Temporarily drop the delete trigger (used strictly during controlled demo resets).
     */
    public static function dropDeleteTrigger(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'sqlite') {
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_DELETE_TRIGGER);

            return;
        }

        if ($driver === 'pgsql') {
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_DELETE_TRIGGER.' ON audit_logs');
        }
    }

    /**
     * Drop all audit log immutability triggers.
     */
    public static function dropImmutabilityTriggers(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'sqlite') {
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_UPDATE_TRIGGER);
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_DELETE_TRIGGER);

            return;
        }

        if ($driver === 'pgsql') {
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_UPDATE_TRIGGER.' ON audit_logs');
            DB::statement('DROP TRIGGER IF EXISTS '.self::SQLITE_DELETE_TRIGGER.' ON audit_logs');
            DB::statement('DROP FUNCTION IF EXISTS '.self::PGSQL_TRIGGER_FUNCTION.'()');
        }
    }

    /**
     * Backwards-compatible wrapper for SQLite immutability trigger installation.
     */
    public static function installSqliteImmutabilityTriggers(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            return;
        }

        self::installImmutabilityTriggers();
    }

    /**
     * Backwards-compatible wrapper for dropping the SQLite delete trigger.
     */
    public static function dropSqliteDeleteTrigger(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            return;
        }

        self::dropDeleteTrigger();
    }

    /**
     * Backwards-compatible wrapper for dropping SQLite immutability triggers.
     */
    public static function dropSqliteImmutabilityTriggers(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            return;
        }

        self::dropImmutabilityTriggers();
    }
}
