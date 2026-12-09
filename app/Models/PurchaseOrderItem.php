<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseOrderItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'purchase_order_id',
        'item_type',
        'device_type',
        'brand',
        'model',
        'description',
        'quantity',
        'received_quantity',
        'unit_cost',
        'warranty_months',
        'specs',
    ];

    protected $casts = [
        'quantity' => 'integer',
        'received_quantity' => 'integer',
        'unit_cost' => 'float',
        'warranty_months' => 'integer',
        'specs' => 'array',
    ];

    protected $appends = [
        'line_total',
        'remaining_quantity',
    ];

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class);
    }

    public function getLineTotalAttribute(): float
    {
        return round($this->quantity * $this->unit_cost, 2);
    }

    public function getRemainingQuantityAttribute(): int
    {
        return max(0, $this->quantity - $this->received_quantity);
    }
}
