<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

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

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
