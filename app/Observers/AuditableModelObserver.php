<?php

namespace App\Observers;

use App\Models\AuditLog;
use App\Models\Contract;
use App\Models\Device;
use App\Models\Employee;
use App\Models\MaintenanceLog;
use App\Models\RoleProfile;
use App\Models\SoftwareLicense;
use App\Models\Stockroom;
use App\Services\AuditLogService;
use App\Services\ItamTrackingService;
use Illuminate\Database\Eloquent\Model;

class AuditableModelObserver
{
    private const IGNORED_ATTRIBUTES = [
        'password',
        'remember_token',
        'updated_at',
        'created_at',
    ];

    private static bool $isRecording = false;

    public function created(Model $model): void
    {
        $this->logEvent($model, 'created', null, $this->sanitizeAttributes($model->getAttributes()));
    }

    public function updated(Model $model): void
    {
        $dirty = $this->sanitizeAttributes($model->getDirty());
        if ($dirty === []) {
            return;
        }

        $before = [];
        $after = [];
        foreach ($dirty as $key => $newValue) {
            $before[$key] = $model->getOriginal($key);
            $after[$key] = $newValue;
        }

        $this->logEvent($model, 'updated', $before, $after);
    }

    public function deleted(Model $model): void
    {
        $this->logEvent($model, 'deleted', $this->sanitizeAttributes($model->getOriginal()), null);
    }

    /**
     * @param  array<string, mixed>|null  $before
     * @param  array<string, mixed>|null  $after
     */
    private function logEvent(Model $model, string $verb, ?array $before, ?array $after): void
    {
        if (self::$isRecording || $model instanceof AuditLog) {
            return;
        }

        self::$isRecording = true;

        try {
            ItamTrackingService::flushCache();

            [$category, $prefix] = $this->resolveCategoryAndPrefix($model);
            $label = $this->resolveLabel($model);

            AuditLogService::record(
                category: $category,
                action: "{$prefix}.{$verb}",
                summary: ucfirst($prefix)." {$label} {$verb}",
                subject: $model,
                subjectLabel: $label,
                metadata: [
                    'before' => $before,
                    'after' => $after,
                ],
            );
        } finally {
            self::$isRecording = false;
        }
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function resolveCategoryAndPrefix(Model $model): array
    {
        return match (true) {
            $model instanceof Device => ['asset', 'asset'],
            $model instanceof SoftwareLicense => ['license', 'license'],
            $model instanceof MaintenanceLog => ['maintenance', 'maintenance'],
            $model instanceof Stockroom => ['stockroom', 'stockroom'],
            $model instanceof Contract => ['contract', 'contract'],
            $model instanceof Employee => ['system', 'employee'],
            $model instanceof RoleProfile => ['system', 'role_profile'],
            default => ['system', strtolower(class_basename($model))],
        };
    }

    private function resolveLabel(Model $model): string
    {
        if ($model instanceof Device) {
            return trim("{$model->asset_tag} ({$model->brand} {$model->model})");
        }

        if ($model instanceof Stockroom) {
            return trim("{$model->code} ({$model->name})");
        }

        if ($model instanceof Contract) {
            return trim("{$model->contract_number} ({$model->title})");
        }

        if ($model instanceof MaintenanceLog) {
            $detail = trim(implode(' · ', array_filter([
                $model->type ? ucfirst((string) $model->type) : null,
                $model->title ?: null,
            ])));

            return $detail !== '' ? "#{$model->id} ({$detail})" : "#{$model->id}";
        }

        return (string) ($model->getAttribute('name') ?? "#{$model->getKey()}");
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitizeAttributes(array $attributes): array
    {
        return array_diff_key($attributes, array_flip(self::IGNORED_ATTRIBUTES));
    }
}
