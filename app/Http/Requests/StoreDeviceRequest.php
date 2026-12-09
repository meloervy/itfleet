<?php

namespace App\Http\Requests;

use App\Models\Device;
use Illuminate\Foundation\Http\FormRequest;

class StoreDeviceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Device::class) ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return self::deviceRules();
    }

    /**
     * Shared device validation rules for creation and update requests.
     *
     * @return array<string, mixed>
     */
    public static function deviceRules(?int $deviceId = null): array
    {
        $lifecycleRule = $deviceId ? ['required'] : ['nullable'];

        return [
            'asset_tag' => ['required', 'string', 'max:50', 'unique:devices,asset_tag'.($deviceId ? ','.$deviceId : '')],
            'serial_number' => ['nullable', 'string', 'max:100', 'unique:devices,serial_number'.($deviceId ? ','.$deviceId : '')],
            'barcode' => ['nullable', 'string', 'max:100'],
            'techspecs_id' => ['nullable', 'string', 'max:100'],
            'image_url' => ['nullable', 'string', 'max:500'],
            'device_type' => ['required', 'in:laptop,desktop,monitor,mobile,peripheral'],
            'brand' => ['required', 'string', 'max:100'],
            'model' => ['required', 'string', 'max:100'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'cpu' => ['nullable', 'required_if:device_type,laptop,desktop', 'string', 'max:150'],
            'cpu_tier' => ['nullable', 'required_if:device_type,laptop,desktop', 'in:entry,mid,high,workstation'],
            'ram_gb' => ['nullable', 'required_if:device_type,laptop,desktop', 'integer', 'min:1'],
            'storage_type' => ['nullable', 'required_if:device_type,laptop,desktop', 'in:HDD,SSD'],
            'storage_gb' => ['nullable', 'required_if:device_type,laptop,desktop', 'integer', 'min:1'],
            'gpu' => ['nullable', 'string', 'max:150'],
            'gpu_tier' => ['nullable', 'required_if:device_type,laptop,desktop', 'in:none,integrated,dedicated-entry,dedicated-high'],
            'specifications' => ['nullable', 'array'],
            'specifications.*' => ['nullable', 'string', 'max:255'],
            'year_acquired' => ['required', 'integer', 'min:2000', 'max:'.(date('Y') + 1)],
            'purchase_cost' => ['nullable', 'numeric', 'min:0'],
            'purchase_date' => ['nullable', 'date'],
            'depreciation_rate_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'depreciation_method' => ['nullable', 'in:straight_line,double_declining,sum_of_years_digits'],
            'useful_life_years' => ['nullable', 'integer', 'min:1', 'max:30'],
            'salvage_value' => ['nullable', 'numeric', 'min:0'],
            'vendor' => ['nullable', 'string', 'max:100'],
            'warranty_start' => ['nullable', 'date'],
            'warranty_expiry' => ['nullable', 'date', 'after_or_equal:warranty_start'],
            'eol_date' => ['nullable', 'date'],
            'eos_date' => ['nullable', 'date'],
            'contract_sla' => ['nullable', 'string', 'max:100'],
            'condition' => ['required', 'in:excellent,good,fair,needs_repair,retired'],
            'status' => ['required', 'in:available,assigned,in_repair,retired'],
            'lifecycle_stage' => [...$lifecycleRule, 'in:acquisition,deployment,reclaimed,maintenance,retirement'],
            'notes' => ['nullable', 'string'],
        ];
    }

    /**
     * Normalize validated attributes for Device persistence.
     *
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    public static function normalizeAttributes(array $validated): array
    {
        if (isset($validated['specifications']) && is_array($validated['specifications'])) {
            $cleanedSpecs = array_filter(
                array_map(fn ($v) => trim((string) $v), $validated['specifications']),
                fn ($v) => $v !== ''
            );
            $validated['specifications'] = ! empty($cleanedSpecs) ? $cleanedSpecs : null;
        }

        if (! in_array($validated['device_type'], Device::COMPUTE_TYPES, true)) {
            $validated['gpu_tier'] = $validated['gpu_tier'] ?? 'none';
        }

        return $validated;
    }

    /**
     * Return validated and normalized payload.
     *
     * @return array<string, mixed>
     */
    public function normalizedPayload(): array
    {
        return self::normalizeAttributes($this->validated());
    }
}
