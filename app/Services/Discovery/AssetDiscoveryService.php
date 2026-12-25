<?php

namespace App\Services\Discovery;

use App\Models\Device;
use App\Services\AuditLogService;
use Illuminate\Support\Arr;

class AssetDiscoveryService
{
    public const SOURCE_PRECEDENCE = [
        'mdm' => 100,
        'edr' => 80,
        'agent' => 60,
        'network' => 40,
        'manual' => 20,
    ];

    public function __construct(
        private CatalogNormalizer $normalizer,
    ) {}

    /**
     * Ingest and reconcile a single discovery payload into the hardware inventory.
     *
     * @param  array<string, mixed>  $payload
     * @return array{action: string, reconciled: bool, device: Device, decisions: array<string, mixed>}
     */
    public function ingest(array $payload): array
    {
        $source = strtolower(trim((string) ($payload['source'] ?? 'agent')));
        $incomingPriority = self::SOURCE_PRECEDENCE[$source] ?? 10;

        $device = $this->findExistingDevice($payload);
        $normalizedBrand = isset($payload['brand'])
            ? $this->normalizer->normalizeBrand((string) $payload['brand'])
            : null;

        if (! $device) {
            $deviceType = $payload['device_type'] ?? 'laptop';
            $isCompute = in_array($deviceType, Device::COMPUTE_TYPES, true);

            $device = Device::create([
                'asset_uuid' => $payload['asset_uuid'] ?? null,
                'asset_tag' => $payload['asset_tag'] ?? $this->generateDiscoveryAssetTag($deviceType),
                'serial_number' => $payload['serial_number'] ?? null,
                'barcode' => $payload['barcode'] ?? null,
                'device_type' => $deviceType,
                'brand' => $normalizedBrand ?? 'Unknown',
                'model' => trim((string) ($payload['model'] ?? 'Discovered Device')),
                'location' => $payload['location'] ?? null,
                'stockroom_id' => $payload['stockroom_id'] ?? null,
                'cpu' => $payload['cpu'] ?? ($isCompute ? 'Unknown CPU' : null),
                'cpu_tier' => $payload['cpu_tier'] ?? ($isCompute ? 'mid' : null),
                'ram_gb' => $payload['ram_gb'] ?? ($isCompute ? 8 : null),
                'storage_type' => $payload['storage_type'] ?? ($isCompute ? 'SSD' : null),
                'storage_gb' => $payload['storage_gb'] ?? ($isCompute ? 256 : null),
                'gpu' => $payload['gpu'] ?? null,
                'gpu_tier' => $payload['gpu_tier'] ?? ($isCompute ? 'integrated' : 'none'),
                'specifications' => $payload['specifications'] ?? null,
                'software_info' => $payload['software_info'] ?? null,
                'system_status' => $payload['system_status'] ?? null,
                'identification_info' => $payload['identification_info'] ?? null,
                'year_acquired' => (int) ($payload['year_acquired'] ?? now()->year),
                'condition' => $payload['condition'] ?? 'good',
                'status' => $payload['status'] ?? 'available',
                'lifecycle_stage' => $payload['lifecycle_stage'] ?? 'acquisition',
                'last_seen_at' => now(),
                'discovery_source' => $source,
                'reconciliation_metadata' => [
                    'source' => $source,
                    'priority' => $incomingPriority,
                    'ingested_at' => now()->toIso8601String(),
                ],
            ]);

            AuditLogService::record(
                category: 'discovery',
                action: 'discovery.created',
                summary: "Discovered new asset {$device->asset_tag} via {$source}",
                subject: $device,
                subjectLabel: "{$device->asset_tag} ({$device->brand} {$device->model})",
                metadata: ['source' => $source, 'serial_number' => $device->serial_number],
            );

            return [
                'action' => 'created',
                'reconciled' => true,
                'device' => $device->fresh(),
                'decisions' => ['created_from_source' => $source],
            ];
        }

        $existingSource = strtolower((string) ($device->discovery_source ?? 'manual'));
        $existingPriority = self::SOURCE_PRECEDENCE[$existingSource] ?? 20;

        $candidateAttributes = array_filter([
            'brand' => $normalizedBrand,
            'model' => isset($payload['model']) ? trim((string) $payload['model']) : null,
            'location' => $payload['location'] ?? null,
            'cpu' => $payload['cpu'] ?? null,
            'cpu_tier' => $payload['cpu_tier'] ?? null,
            'ram_gb' => $payload['ram_gb'] ?? null,
            'storage_type' => $payload['storage_type'] ?? null,
            'storage_gb' => $payload['storage_gb'] ?? null,
            'gpu' => $payload['gpu'] ?? null,
            'gpu_tier' => $payload['gpu_tier'] ?? null,
            'specifications' => $payload['specifications'] ?? null,
            'software_info' => $payload['software_info'] ?? null,
            'system_status' => $payload['system_status'] ?? null,
            'identification_info' => $payload['identification_info'] ?? null,
            'barcode' => $payload['barcode'] ?? null,
        ], fn ($value) => $value !== null && $value !== '');

        $updates = [
            'last_seen_at' => now(),
            'is_stale' => false,
            'flagged_stale_at' => null,
        ];
        $decisions = [
            'incoming_source' => $source,
            'incoming_priority' => $incomingPriority,
            'existing_source' => $existingSource,
            'existing_priority' => $existingPriority,
            'overwritten_fields' => [],
            'skipped_fields' => [],
        ];

        $canOverwrite = $incomingPriority >= $existingPriority;

        foreach ($candidateAttributes as $field => $value) {
            $currentValue = $device->getAttribute($field);

            if ($currentValue === null || $currentValue === '' || $canOverwrite) {
                if ($currentValue !== $value) {
                    $updates[$field] = $value;
                    $decisions['overwritten_fields'][] = $field;
                }
            } else {
                $decisions['skipped_fields'][] = $field;
            }
        }

        if ($canOverwrite) {
            $updates['discovery_source'] = $source;
        }

        $existingMeta = is_array($device->reconciliation_metadata) ? $device->reconciliation_metadata : [];
        $updates['reconciliation_metadata'] = array_merge($existingMeta, [
            'last_reconciled_at' => now()->toIso8601String(),
            'last_decision' => $decisions,
        ]);

        $device->update($updates);

        AuditLogService::record(
            category: 'discovery',
            action: 'discovery.reconciled',
            summary: "Reconciled {$device->asset_tag} from {$source} (priority {$incomingPriority} vs {$existingPriority})",
            subject: $device,
            subjectLabel: "{$device->asset_tag} ({$device->brand} {$device->model})",
            metadata: Arr::only($decisions, ['incoming_source', 'existing_source', 'overwritten_fields', 'skipped_fields']),
        );

        return [
            'action' => 'updated',
            'reconciled' => $canOverwrite,
            'device' => $device->fresh(),
            'decisions' => $decisions,
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function findExistingDevice(array $payload): ?Device
    {
        if (! empty($payload['serial_number'])) {
            $bySerial = Device::where('serial_number', trim((string) $payload['serial_number']))->first();
            if ($bySerial) {
                return $bySerial;
            }
        }

        if (! empty($payload['asset_uuid'])) {
            $byUuid = Device::where('asset_uuid', trim((string) $payload['asset_uuid']))->first();
            if ($byUuid) {
                return $byUuid;
            }
        }

        if (! empty($payload['asset_tag'])) {
            return Device::where('asset_tag', trim((string) $payload['asset_tag']))->first();
        }

        return null;
    }

    private function generateDiscoveryAssetTag(string $deviceType): string
    {
        $prefix = match ($deviceType) {
            'desktop' => 'DSK',
            'monitor' => 'MON',
            'mobile' => 'MOB',
            'peripheral' => 'PER',
            default => 'LAP',
        };

        $seq = Device::where('asset_tag', 'like', "{$prefix}-DSC-%")->count() + 1;

        do {
            $candidate = sprintf('%s-DSC-%04d', $prefix, $seq);
            $seq++;
        } while (Device::where('asset_tag', $candidate)->exists());

        return $candidate;
    }
}
