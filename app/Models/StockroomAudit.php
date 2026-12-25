<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StockroomAudit extends Model
{
    use HasFactory;

    public const STATUSES = ['in_progress', 'completed', 'cancelled'];

    protected $fillable = [
        'audit_code',
        'stockroom_id',
        'conducted_by_user_id',
        'status',
        'expected_count',
        'verified_count',
        'missing_count',
        'unexpected_count',
        'custody_mismatch_count',
        'notes',
        'started_at',
        'completed_at',
    ];

    protected $casts = [
        'expected_count' => 'integer',
        'verified_count' => 'integer',
        'missing_count' => 'integer',
        'unexpected_count' => 'integer',
        'custody_mismatch_count' => 'integer',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function stockroom(): BelongsTo
    {
        return $this->belongsTo(Stockroom::class);
    }

    public function conductor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'conducted_by_user_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(StockroomAuditItem::class)->orderByDesc('scanned_at')->orderByDesc('id');
    }
}
