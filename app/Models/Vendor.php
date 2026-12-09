<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Vendor extends Model
{
    use HasFactory;

    public const CATEGORIES = [
        'hardware',
        'software',
        'reseller',
        'maintenance',
        'telecom',
    ];

    public const STATUSES = [
        'active',
        'preferred',
        'suspended',
        'inactive',
    ];

    protected $fillable = [
        'name',
        'code',
        'category',
        'contact_name',
        'contact_email',
        'contact_phone',
        'website',
        'account_number',
        'contract_sla',
        'payment_terms',
        'status',
        'notes',
    ];

    public function purchaseOrders(): HasMany
    {
        return $this->hasMany(PurchaseOrder::class)->orderByDesc('created_at');
    }
}
