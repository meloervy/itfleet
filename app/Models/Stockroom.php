<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Stockroom extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'code',
        'location',
        'region',
        'manager_name',
        'min_stock_threshold',
        'is_active',
        'notes',
    ];

    protected $casts = [
        'min_stock_threshold' => 'integer',
        'is_active' => 'boolean',
    ];

    public function devices(): HasMany
    {
        return $this->hasMany(Device::class);
    }

    public function outgoingTransfers(): HasMany
    {
        return $this->hasMany(StockroomTransfer::class, 'from_stockroom_id');
    }

    public function incomingTransfers(): HasMany
    {
        return $this->hasMany(StockroomTransfer::class, 'to_stockroom_id');
    }

    /**
     * Count available devices currently stored in this stockroom.
     */
    public function availableDevicesCount(): int
    {
        return $this->devices()
            ->where('status', 'available')
            ->whereNotIn('condition', ['needs_repair', 'retired'])
            ->count();
    }

    /**
     * Determine whether available stock is below the configured minimum threshold.
     */
    public function isLowStock(): bool
    {
        return $this->is_active && $this->availableDevicesCount() < $this->min_stock_threshold;
    }
}
