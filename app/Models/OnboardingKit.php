<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OnboardingKit extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'role_profile_id',
        'description',
        'include_compute_device',
        'accessory_device_types',
        'software_license_ids',
        'consumable_items',
        'is_active',
    ];

    protected $casts = [
        'include_compute_device' => 'boolean',
        'accessory_device_types' => 'array',
        'software_license_ids' => 'array',
        'consumable_items' => 'array',
        'is_active' => 'boolean',
    ];

    public function roleProfile(): BelongsTo
    {
        return $this->belongsTo(RoleProfile::class);
    }
}
