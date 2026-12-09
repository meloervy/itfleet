<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Assignment extends Model
{
    use HasFactory;

    protected $fillable = [
        'device_id',
        'employee_id',
        'assigned_at',
        'unassigned_at',
        'expected_return_at',
        'match_score',
        'assignment_source',
        'checked_out_by_user_id',
        'checked_in_by_user_id',
        'checkout_condition',
        'checkin_condition',
        'accessories',
        'checkout_notes',
        'checkin_notes',
    ];

    protected $casts = [
        'assigned_at' => 'datetime',
        'unassigned_at' => 'datetime',
        'expected_return_at' => 'date',
        'match_score' => 'float',
        'accessories' => 'array',
    ];

    protected $appends = [
        'is_overdue',
    ];

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function checkedOutBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'checked_out_by_user_id');
    }

    public function checkedInBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'checked_in_by_user_id');
    }

    /**
     * Determine whether an active loaner/temporary assignment is past its expected return date.
     */
    public function getIsOverdueAttribute(): bool
    {
        if ($this->unassigned_at !== null || $this->expected_return_at === null) {
            return false;
        }

        return Carbon::parse($this->expected_return_at)->endOfDay()->isPast();
    }
}
