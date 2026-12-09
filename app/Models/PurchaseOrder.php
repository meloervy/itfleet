<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseOrder extends Model
{
    use HasFactory;

    public const STATUSES = [
        'draft',
        'submitted',
        'approved',
        'ordered',
        'partially_received',
        'received',
        'cancelled',
    ];

    protected $fillable = [
        'po_number',
        'vendor_id',
        'requested_by_user_id',
        'approved_by_user_id',
        'title',
        'department',
        'cost_center',
        'status',
        'order_date',
        'expected_delivery_date',
        'received_at',
        'total_amount',
        'notes',
    ];

    protected $casts = [
        'order_date' => 'date',
        'expected_delivery_date' => 'date',
        'received_at' => 'datetime',
        'total_amount' => 'float',
    ];

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by_user_id');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by_user_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PurchaseOrderItem::class)->orderBy('id');
    }

    /**
     * Recompute and persist the total PO amount from line items.
     */
    public function recalculateTotal(): float
    {
        $total = round((float) $this->items()->get()->sum(
            fn (PurchaseOrderItem $item): float => $item->quantity * $item->unit_cost
        ), 2);

        $this->update(['total_amount' => $total]);

        return $total;
    }
}
