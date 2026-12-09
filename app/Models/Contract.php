<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Contract extends Model
{
    use HasFactory;

    public const TYPES = ['msa', 'ela', 'lease', 'warranty', 'support', 'saas'];

    public const STATUSES = ['draft', 'active', 'expiring_soon', 'expired', 'cancelled'];

    protected $fillable = [
        'contract_number',
        'title',
        'vendor_id',
        'contract_type',
        'status',
        'start_date',
        'end_date',
        'notice_days',
        'auto_renew',
        'annual_value',
        'owner_user_id',
        'notes',
    ];

    protected $casts = [
        'start_date' => 'date',
        'end_date' => 'date',
        'notice_days' => 'integer',
        'auto_renew' => 'boolean',
        'annual_value' => 'float',
    ];

    protected $appends = [
        'days_until_expiry',
        'opt_out_deadline',
        'is_within_notice_window',
    ];

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function getDaysUntilExpiryAttribute(): ?int
    {
        if (! $this->end_date) {
            return null;
        }

        return (int) Carbon::now()->startOfDay()->diffInDays(Carbon::parse($this->end_date)->startOfDay(), false);
    }

    public function getOptOutDeadlineAttribute(): ?string
    {
        if (! $this->end_date) {
            return null;
        }

        return Carbon::parse($this->end_date)->subDays($this->notice_days ?? 60)->toDateString();
    }

    public function getIsWithinNoticeWindowAttribute(): bool
    {
        if (! $this->end_date || in_array($this->status, ['cancelled', 'expired'], true)) {
            return false;
        }

        $deadline = Carbon::parse($this->end_date)->subDays($this->notice_days ?? 60)->startOfDay();

        return Carbon::now()->startOfDay()->greaterThanOrEqualTo($deadline)
            && Carbon::now()->startOfDay()->lessThanOrEqualTo(Carbon::parse($this->end_date)->endOfDay());
    }
}
