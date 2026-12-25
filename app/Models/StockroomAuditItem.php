<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockroomAuditItem extends Model
{
    use HasFactory;

    public const RESULTS = ['verified', 'missing', 'unexpected_location', 'custody_mismatch', 'unknown'];

    protected $fillable = [
        'stockroom_audit_id',
        'device_id',
        'scanned_identifier',
        'result',
        'expected_stockroom_id',
        'device_status_at_scan',
        'reconciled',
        'notes',
        'scanned_at',
    ];

    protected $casts = [
        'reconciled' => 'boolean',
        'scanned_at' => 'datetime',
    ];

    public function audit(): BelongsTo
    {
        return $this->belongsTo(StockroomAudit::class, 'stockroom_audit_id');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }
}
