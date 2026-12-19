<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Consumable extends Model
{
    use HasFactory;

    public const CATEGORIES = [
        'charger',
        'mouse',
        'keyboard',
        'cable',
        'dongle',
        'audio',
        'bag',
        'other',
    ];

    protected $fillable = [
        'sku',
        'name',
        'category',
        'brand',
        'stockroom_id',
        'location',
        'qty_on_hand',
        'min_threshold',
        'unit_cost',
        'notes',
    ];

    protected $casts = [
        'qty_on_hand' => 'integer',
        'min_threshold' => 'integer',
        'unit_cost' => 'float',
    ];

    public function stockroom(): BelongsTo
    {
        return $this->belongsTo(Stockroom::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(ConsumableTransaction::class);
    }

    public function isLowStock(): bool
    {
        return $this->qty_on_hand <= $this->min_threshold;
    }
}
