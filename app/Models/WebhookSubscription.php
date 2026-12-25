<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WebhookSubscription extends Model
{
    use HasFactory;

    public const SUPPORTED_EVENTS = [
        'asset.created',
        'asset.state_changed',
        'asset.lost_stolen',
        'asset.warranty_expiring',
        'stockroom.low_stock',
        'contract.expiring',
        'license.renewal_alert',
        '*',
    ];

    protected $fillable = [
        'name',
        'url',
        'secret',
        'events',
        'is_active',
        'last_triggered_at',
        'last_status_code',
        'failure_count',
        'created_by_user_id',
    ];

    protected $casts = [
        'secret' => 'encrypted',
        'events' => 'array',
        'is_active' => 'boolean',
        'last_triggered_at' => 'datetime',
        'last_status_code' => 'integer',
        'failure_count' => 'integer',
    ];

    protected $hidden = [
        'secret',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    /**
     * Determine whether this subscription listens for the given event name.
     */
    public function subscribesTo(string $event): bool
    {
        $events = is_array($this->events) ? $this->events : [];

        return in_array('*', $events, true) || in_array($event, $events, true);
    }
}
