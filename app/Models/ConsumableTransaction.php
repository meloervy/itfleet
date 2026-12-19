<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConsumableTransaction extends Model
{
    use HasFactory;

    protected $fillable = [
        'consumable_id',
        'employee_id',
        'performed_by_user_id',
        'type',
        'quantity_delta',
        'qty_after',
        'notes',
    ];

    protected $casts = [
        'quantity_delta' => 'integer',
        'qty_after' => 'integer',
    ];

    public function consumable(): BelongsTo
    {
        return $this->belongsTo(Consumable::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function performedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by_user_id');
    }
}
