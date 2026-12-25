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
            'barcode' => ['nullable', 'string', 'max:100', 'unique:devices,barcode'.($deviceId ? ','.$deviceId : '')],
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
            'software_info' => ['nullable', 'array'],
            'software_info.os_name' => ['nullable', 'string', 'max:150'],
            'software_info.os_edition' => ['nullable', 'string', 'max:150'],
            'software_info.os_version' => ['nullable', 'string', 'max:100'],
            'software_info.os_architecture' => ['nullable', 'string', 'max:100'],
            'software_info.os_serial' => ['nullable', 'string', 'max:150'],
            'software_info.installations_count' => ['nullable', 'integer', 'min:0'],
            'software_info.dependencies_count' => ['nullable', 'integer', 'min:0'],
            'software_info.description' => ['nullable', 'string', 'max:500'],
            'software_info.installed_apps' => ['nullable', 'array'],
            'software_info.installed_apps.*.name' => ['nullable', 'string', 'max:150'],
            'software_info.installed_apps.*.version' => ['nullable', 'string', 'max:80'],
            'software_info.installed_apps.*.vendor' => ['nullable', 'string', 'max:150'],
            'system_status' => ['nullable', 'array'],
            'system_status.connectivity' => ['nullable', 'in:online,offline'],
            'system_status.agent_version' => ['nullable', 'string', 'max:100'],
            'system_status.last_report_label' => ['nullable', 'string', 'max:150'],
            'system_status.antivirus_enabled' => ['nullable', 'boolean'],
            'system_status.antivirus_name' => ['nullable', 'string', 'max:150'],
            'system_status.firewall_enabled' => ['nullable', 'boolean'],
            'system_status.firewall_name' => ['nullable', 'string', 'max:150'],
            'system_status.encryption_enabled' => ['nullable', 'boolean'],
            'system_status.encryption_name' => ['nullable', 'string', 'max:150'],
            'system_status.health_status' => ['nullable', 'in:healthy,warning,critical'],
            'system_status.health_summary' => ['nullable', 'string', 'max:255'],
            'system_status.health_alerts' => ['nullable', 'array'],
            'system_status.health_alerts.*' => ['nullable', 'string', 'max:255'],
            'system_status.policy_rule' => ['nullable', 'string', 'max:150'],
            'system_status.uptime_hours' => ['nullable', 'integer', 'min:0'],
            'system_status.uptime_label' => ['nullable', 'string', 'max:100'],
            'system_status.last_boot_at' => ['nullable', 'string', 'max:100'],
            'system_status.timezone_caption' => ['nullable', 'string', 'max:150'],
            'system_status.timezone_utc_offset' => ['nullable', 'string', 'max:80'],
            'system_status.last_updated_at' => ['nullable', 'string', 'max:100'],
            'identification_info' => ['nullable', 'array'],
            'identification_info.device_name' => ['nullable', 'string', 'max:150'],
            'identification_info.dns_name' => ['nullable', 'string', 'max:255'],
            'identification_info.ip_address' => ['nullable', 'string', 'max:100'],
            'identification_info.network_address' => ['nullable', 'string', 'max:100'],
            'identification_info.mac_address' => ['nullable', 'string', 'max:100'],
            'identification_info.domain_workgroup' => ['nullable', 'string', 'max:150'],
            'identification_info.computer_type' => ['nullable', 'string', 'max:100'],
            'identification_info.hypervisor' => ['nullable', 'boolean'],
            'identification_info.virtual_machine' => ['nullable', 'boolean'],
            'identification_info.manufacturer' => ['nullable', 'string', 'max:150'],
            'identification_info.motherboard_vendor' => ['nullable', 'string', 'max:150'],
            'identification_info.motherboard' => ['nullable', 'string', 'max:200'],
            'identification_info.bios_version' => ['nullable', 'string', 'max:150'],
            'identification_info.memory_vendor' => ['nullable', 'string', 'max:150'],
            'identification_info.memory_details' => ['nullable', 'string', 'max:200'],
            'identification_info.storage_vendor' => ['nullable', 'string', 'max:150'],
            'identification_info.storage_details' => ['nullable', 'string', 'max:200'],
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

        foreach (['software_info', 'system_status', 'identification_info'] as $profileKey) {
            if (! array_key_exists($profileKey, $validated)) {
                continue;
            }

            if (! is_array($validated[$profileKey])) {
                $validated[$profileKey] = null;

                continue;
            }

            $cleanedProfile = [];

            foreach ($validated[$profileKey] as $key => $value) {
                if (is_bool($value) || is_int($value)) {
                    $cleanedProfile[$key] = $value;

                    continue;
                }

                if (is_string($value)) {
                    $trimmed = trim($value);
                    if ($trimmed !== '') {
                        $cleanedProfile[$key] = $trimmed;
                    }

                    continue;
                }

                if (is_array($value)) {
                    if ($key === 'health_alerts') {
                        $items = array_values(array_filter(
                            array_map(fn ($item) => is_string($item) ? trim($item) : '', $value),
                            fn ($item) => $item !== ''
                        ));
                        if (! empty($items)) {
                            $cleanedProfile[$key] = $items;
                        }
                    } elseif ($key === 'installed_apps') {
                        $apps = [];
                        foreach ($value as $app) {
                            if (! is_array($app)) {
                                continue;
                            }
                            $entry = array_filter(
                                array_map(fn ($v) => is_string($v) ? trim($v) : $v, $app),
                                fn ($v) => $v !== null && $v !== ''
                            );
                            if (! empty($entry['name'])) {
                                $apps[] = $entry;
                            }
                        }
                        if (! empty($apps)) {
                            $cleanedProfile[$key] = $apps;
                        }
                    } elseif (! empty($value)) {
                        $cleanedProfile[$key] = $value;
                    }
                }
            }

            $validated[$profileKey] = ! empty($cleanedProfile) ? $cleanedProfile : null;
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
