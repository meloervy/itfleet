<?php

namespace App\Http\Requests;

use App\Models\User;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProfileUpdateRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => [
                'required',
                'string',
                'lowercase',
                'email',
                'max:255',
                Rule::unique(User::class)->ignore($this->user()->id),
            ],
            'department' => ['nullable', 'string', 'max:100'],
            'job_title' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:50'],
            'avatar' => [
                'nullable',
                'string',
                function (string $attribute, mixed $value, Closure $fail): void {
                    $path = trim((string) $value);
                    if ($path === '') {
                        return;
                    }

                    if (preg_match('/[\x00-\x1F\x7F]/', $path) || preg_match('/\.svg(?:[?#].*)?$/i', $path)) {
                        $fail('Avatar must be a valid raster image URL or local path (SVG is not permitted).');

                        return;
                    }

                    if (preg_match('#^https?://#i', $path)) {
                        if (! filter_var($path, FILTER_VALIDATE_URL)) {
                            $fail('Invalid avatar URL.');
                        }

                        return;
                    }

                    if ((str_starts_with($path, 'public/') || str_starts_with($path, '/'))
                        && ! str_contains($path, '..')
                        && ! str_contains($path, '\\')
                        && preg_match('#^(?:public/|/)[a-zA-Z0-9/_\.\-]+$#', $path)) {
                        return;
                    }

                    $fail('Avatar must be a valid HTTP(S) image URL or safe local image path.');
                },
            ],
            'avatar_file' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp,gif', 'max:5120'],
        ];
    }
}
