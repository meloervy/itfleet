<?php

namespace App\Http\Requests;

use App\Models\Device;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isAdmin() || $this->user()?->isManager();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'po_number' => ['nullable', 'string', 'max:60', 'unique:purchase_orders,po_number'],
            'vendor_id' => ['required', 'integer', 'exists:vendors,id'],
            'title' => ['required', 'string', 'max:180'],
            'department' => ['nullable', 'string', 'max:100'],
            'cost_center' => ['nullable', 'string', 'max:60'],
            'status' => ['nullable', 'in:draft,submitted'],
            'order_date' => ['nullable', 'date'],
            'expected_delivery_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_type' => ['required', 'in:hardware,software'],
            'items.*.device_type' => ['nullable', Rule::in(Device::ALL_TYPES)],
            'items.*.brand' => ['nullable', 'string', 'max:100'],
            'items.*.model' => ['required', 'string', 'max:120'],
            'items.*.description' => ['nullable', 'string', 'max:255'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:500'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
            'items.*.warranty_months' => ['nullable', 'integer', 'min:0', 'max:120'],
            'items.*.specs' => ['nullable', 'array'],
        ];
    }
}
