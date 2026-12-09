<?php

namespace App\Http\Requests;

use App\Models\Device;
use Illuminate\Foundation\Http\FormRequest;

class UpdateDeviceRequest extends FormRequest
{
    public function authorize(): bool
    {
        $device = Device::find($this->route('id'));

        if (! $device) {
            return $this->user()?->isAdmin() || $this->user()?->isManager();
        }

        return $this->user()?->can('update', $device) ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $deviceId = $this->route('id');

        return StoreDeviceRequest::deviceRules(is_numeric($deviceId) ? (int) $deviceId : null);
    }

    /**
     * Return validated and normalized payload.
     *
     * @return array<string, mixed>
     */
    public function normalizedPayload(): array
    {
        return StoreDeviceRequest::normalizeAttributes($this->validated());
    }
}
