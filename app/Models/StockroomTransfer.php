<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockroomTransfer extends Model
{
    use HasFactory;

    public const STATUSES = ['in_transit', 'completed', 'cancelled'];

    protected $fillable = [
        'device_id',
        'from_stockroom_id',
        'to_stockroom_id',
        'initiated_by_user_id',
        'status',
        'notes',
        'shipped_at',
        'received_at',
    ];

    protected $casts = [
        'shipped_at' => 'datetime',
        'received_at' => 'datetime',
    ];

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function fromStockroom(): BelongsTo
    {
        return $this->belongsTo(Stockroom::class, 'from_stockroom_id');
    }

    public function toStockroom(): BelongsTo
    {
        return $this->belongsTo(Stockroom::class, 'to_stockroom_id');
    }

    public function initiator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'initiated_by_user_id');
    }
}
