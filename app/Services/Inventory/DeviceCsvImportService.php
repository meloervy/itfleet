<?php

namespace App\Services\Inventory;

use App\Models\Device;
use App\Models\LifecycleEvent;
use App\Models\Stockroom;
use App\Services\AuditLogService;
use Illuminate\Support\Facades\DB;

class DeviceCsvImportService
{
    private const ALLOWED_TYPES = ['laptop', 'desktop', 'monitor', 'mobile', 'peripheral'];

    private const ALLOWED_CPU_TIERS = ['entry', 'mid', 'high', 'workstation'];

    private const ALLOWED_STORAGE_TYPES = ['HDD', 'SSD'];

    private const ALLOWED_GPU_TIERS = ['none', 'integrated', 'dedicated-entry', 'dedicated-high'];

    private const ALLOWED_CONDITIONS = ['excellent', 'good', 'fair', 'needs_repair', 'retired'];

    private const ALLOWED_STATUSES = ['available', 'assigned', 'in_repair', 'retired'];

    private const ALLOWED_STAGES = ['acquisition', 'deployment', 'reclaimed', 'maintenance', 'retirement'];

    /**
     * Validate a hardware CSV file without mutating the database.
     *
     * @return array{
     *   total_rows: int,
     *   valid_count: int,
     *   error_count: int,
     *   valid_rows: list<array<string, mixed>>,
     *   errors: list<array{row: int, asset_tag: string, messages: list<string>}>
     * }
     */
    public function preview(string $path): array
    {
        $parsed = $this->parseAndValidate($path);

        return [
            'total_rows' => $parsed['total_rows'],
            'valid_count' => count($parsed['valid_rows']),
            'error_count' => count($parsed['errors']),
            'valid_rows' => array_slice($parsed['valid_rows'], 0, 25),
            'errors' => $parsed['errors'],
        ];
    }

    /**
     * Import all valid hardware rows from a CSV file inside a transaction.
     *
     * @return array{
     *   total_rows: int,
     *   imported_count: int,
     *   skipped_count: int,
     *   errors: list<array{row: int, asset_tag: string, messages: list<string>}>
     * }
     */
    public function import(string $path, ?int $actorUserId = null): array
    {
        $parsed = $this->parseAndValidate($path);
        $validRows = $parsed['valid_rows'];

        $importedCount = 0;

        if ($validRows !== []) {
            DB::transaction(function () use ($validRows, $actorUserId, &$importedCount): void {
                foreach ($validRows as $payload) {
                    $device = Device::create($payload);

                    LifecycleEvent::create([
                        'device_id' => $device->id,
                        'from_stage' => 'csv_import',
                        'to_stage' => $device->lifecycle_stage,
                        'changed_by_user_id' => $actorUserId,
                        'notes' => 'Asset imported via bulk hardware CSV.',
                    ]);

                    $importedCount++;
                }
            });

            AuditLogService::record(
                category: 'asset',
                action: 'asset.bulk_csv_imported',
                summary: "Bulk imported {$importedCount} hardware asset(s) via CSV (".count($parsed['errors']).' skipped)',
                metadata: [
                    'imported_count' => $importedCount,
                    'skipped_count' => count($parsed['errors']),
                    'total_rows' => $parsed['total_rows'],
                ],
            );
        }

        return [
            'total_rows' => $parsed['total_rows'],
            'imported_count' => $importedCount,
            'skipped_count' => count($parsed['errors']),
            'errors' => $parsed['errors'],
        ];
    }

    /**
     * @return array{
     *   total_rows: int,
     *   valid_rows: list<array<string, mixed>>,
     *   errors: list<array{row: int, asset_tag: string, messages: list<string>}>
     * }
     */
    private function parseAndValidate(string $path): array
    {
        $handle = fopen($path, 'r');
        if ($handle === false) {
            return [
                'total_rows' => 0,
                'valid_rows' => [],
                'errors' => [['row' => 0, 'asset_tag' => '', 'messages' => ['Unable to open CSV file.']]],
            ];
        }

        $rawHeaders = fgetcsv($handle);
        if (! is_array($rawHeaders) || empty($rawHeaders)) {
            fclose($handle);

            return [
                'total_rows' => 0,
                'valid_rows' => [],
                'errors' => [['row' => 0, 'asset_tag' => '', 'messages' => ['CSV file is empty.']]],
            ];
        }

        $rawHeaders[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $rawHeaders[0]);
        $headers = array_map(fn ($h): string => strtolower(trim((string) $h)), $rawHeaders);
        $requiredHeaders = ['asset_tag', 'device_type', 'brand', 'model'];
        $missingHeaders = array_diff($requiredHeaders, $headers);

        if ($missingHeaders !== []) {
            fclose($handle);

            return [
                'total_rows' => 0,
                'valid_rows' => [],
                'errors' => [[
                    'row' => 1,
                    'asset_tag' => '',
                    'messages' => ['Missing required column(s): '.implode(', ', $missingHeaders).'.'],
                ]],
            ];
        }

        $headerIndex = array_flip($headers);
        $stockroomsByCode = Stockroom::all()->keyBy(fn (Stockroom $s): string => strtolower(trim($s->code)));
        $existingTags = array_flip(Device::pluck('asset_tag')->map(fn ($v) => strtolower((string) $v))->all());
        $existingSerials = array_flip(Device::whereNotNull('serial_number')->pluck('serial_number')->map(fn ($v) => strtolower((string) $v))->all());
        $existingBarcodes = array_flip(Device::whereNotNull('barcode')->where('barcode', '!=', '')->pluck('barcode')->map(fn ($v) => strtolower((string) $v))->all());

        $seenTags = [];
        $seenSerials = [];
        $seenBarcodes = [];
        $validRows = [];
        $errors = [];
        $rowNum = 1;
        $totalRows = 0;

        while (($row = fgetcsv($handle)) !== false) {
            $rowNum++;
            if (count(array_filter($row, fn ($v): bool => trim((string) $v) !== '')) === 0) {
                continue;
            }

            $totalRows++;
            $get = static fn (string $col): string => isset($headerIndex[$col]) ? trim((string) ($row[$headerIndex[$col]] ?? '')) : '';

            $assetTag = $get('asset_tag');
            $deviceType = strtolower($get('device_type'));
            $brand = $get('brand');
            $model = $get('model');
            $rowErrors = [];

            if ($assetTag === '') {
                $rowErrors[] = 'asset_tag is required.';
            } else {
                $normTag = strtolower($assetTag);
                if (isset($existingTags[$normTag])) {
                    $rowErrors[] = "asset_tag '{$assetTag}' already exists in inventory.";
                } elseif (isset($seenTags[$normTag])) {
                    $rowErrors[] = "Duplicate asset_tag '{$assetTag}' within CSV file.";
                } else {
                    $seenTags[$normTag] = true;
                }
            }

            if (! in_array($deviceType, self::ALLOWED_TYPES, true)) {
                $rowErrors[] = "Invalid device_type '{$deviceType}'. Allowed: ".implode(', ', self::ALLOWED_TYPES).'.';
            }

            if ($brand === '') {
                $rowErrors[] = 'brand is required.';
            }
            if ($model === '') {
                $rowErrors[] = 'model is required.';
            }

            $serial = $get('serial_number');
            if ($serial !== '') {
                $normSerial = strtolower($serial);
                if (isset($existingSerials[$normSerial])) {
                    $rowErrors[] = "serial_number '{$serial}' already exists in inventory.";
                } elseif (isset($seenSerials[$normSerial])) {
                    $rowErrors[] = "Duplicate serial_number '{$serial}' within CSV file.";
                } else {
                    $seenSerials[$normSerial] = true;
                }
            }

            $barcode = $get('barcode');
            if ($barcode !== '') {
                $normBarcode = strtolower($barcode);
                if (isset($existingBarcodes[$normBarcode])) {
                    $rowErrors[] = "barcode '{$barcode}' already exists in inventory.";
                } elseif (isset($seenBarcodes[$normBarcode])) {
                    $rowErrors[] = "Duplicate barcode '{$barcode}' within CSV file.";
                } else {
                    $seenBarcodes[$normBarcode] = true;
                }
            }

            $isCompute = in_array($deviceType, Device::COMPUTE_TYPES, true);
            $cpu = $get('cpu');
            $cpuTier = strtolower($get('cpu_tier'));
            $ramRaw = $get('ram_gb');
            $storageType = strtoupper($get('storage_type'));
            $storageRaw = $get('storage_gb');
            $gpu = $get('gpu');
            $gpuTier = strtolower($get('gpu_tier'));

            if ($isCompute) {
                if ($cpu === '') {
                    $rowErrors[] = 'cpu is required for compute devices.';
                }
                if (! in_array($cpuTier, self::ALLOWED_CPU_TIERS, true)) {
                    $rowErrors[] = 'cpu_tier must be one of: '.implode(', ', self::ALLOWED_CPU_TIERS).'.';
                }
                if ($ramRaw === '' || ! ctype_digit($ramRaw) || (int) $ramRaw < 1) {
                    $rowErrors[] = 'ram_gb must be a positive integer for compute devices.';
                }
                if (! in_array($storageType, self::ALLOWED_STORAGE_TYPES, true)) {
                    $rowErrors[] = 'storage_type must be HDD or SSD for compute devices.';
                }
                if ($storageRaw === '' || ! ctype_digit($storageRaw) || (int) $storageRaw < 1) {
                    $rowErrors[] = 'storage_gb must be a positive integer for compute devices.';
                }
                if ($gpuTier !== '' && ! in_array($gpuTier, self::ALLOWED_GPU_TIERS, true)) {
                    $rowErrors[] = 'gpu_tier must be one of: '.implode(', ', self::ALLOWED_GPU_TIERS).'.';
                }
            }

            $yearRaw = $get('year_acquired');
            $yearAcquired = (int) now()->year;
            if ($yearRaw !== '') {
                if (! ctype_digit($yearRaw) || (int) $yearRaw < 2000 || (int) $yearRaw > ((int) now()->year + 1)) {
                    $rowErrors[] = 'year_acquired must be a valid year between 2000 and '.((int) now()->year + 1).'.';
                } else {
                    $yearAcquired = (int) $yearRaw;
                }
            }

            $purchaseCost = null;
            $costRaw = $get('purchase_cost');
            if ($costRaw !== '') {
                if (! is_numeric($costRaw) || (float) $costRaw < 0) {
                    $rowErrors[] = 'purchase_cost must be a non-negative number.';
                } else {
                    $purchaseCost = round((float) $costRaw, 2);
                }
            }

            $purchaseDate = $get('purchase_date');
            if ($purchaseDate !== '' && strtotime($purchaseDate) === false) {
                $rowErrors[] = 'purchase_date is not a valid date.';
            }

            $warrantyExpiry = $get('warranty_expiry');
            if ($warrantyExpiry !== '' && strtotime($warrantyExpiry) === false) {
                $rowErrors[] = 'warranty_expiry is not a valid date.';
            }

            $stockroom = null;
            $stockroomCode = $get('stockroom_code');
            if ($stockroomCode !== '') {
                $stockroom = $stockroomsByCode->get(strtolower($stockroomCode));
                if (! $stockroom) {
                    $rowErrors[] = "stockroom_code '{$stockroomCode}' does not match an existing stockroom.";
                }
            }

            $condition = strtolower($get('condition') ?: 'good');
            if (! in_array($condition, self::ALLOWED_CONDITIONS, true)) {
                $rowErrors[] = 'Invalid condition value.';
            }

            $status = strtolower($get('status') ?: 'available');
            if (! in_array($status, self::ALLOWED_STATUSES, true)) {
                $rowErrors[] = 'Invalid status value.';
            }

            $lifecycleStage = strtolower($get('lifecycle_stage') ?: 'acquisition');
            if (! in_array($lifecycleStage, self::ALLOWED_STAGES, true)) {
                $rowErrors[] = 'Invalid lifecycle_stage value.';
            }

            if ($rowErrors !== []) {
                $errors[] = [
                    'row' => $rowNum,
                    'asset_tag' => $assetTag,
                    'messages' => $rowErrors,
                ];

                continue;
            }

            $location = $get('location') ?: ($stockroom?->location ?? null);

            $validRows[] = [
                'asset_tag' => $assetTag,
                'serial_number' => $serial !== '' ? $serial : null,
                'barcode' => $barcode !== '' ? $barcode : null,
                'device_type' => $deviceType,
                'brand' => $brand,
                'model' => $model,
                'location' => $location,
                'stockroom_id' => $stockroom?->id,
                'cpu' => $isCompute ? $cpu : null,
                'cpu_tier' => $isCompute ? $cpuTier : null,
                'ram_gb' => $isCompute ? (int) $ramRaw : null,
                'storage_type' => $isCompute ? $storageType : null,
                'storage_gb' => $isCompute ? (int) $storageRaw : null,
                'gpu' => $gpu !== '' ? $gpu : null,
                'gpu_tier' => $isCompute ? ($gpuTier !== '' ? $gpuTier : 'integrated') : 'none',
                'year_acquired' => $yearAcquired,
                'purchase_cost' => $purchaseCost,
                'purchase_date' => $purchaseDate !== '' ? date('Y-m-d', strtotime($purchaseDate)) : null,
                'vendor' => $get('vendor') ?: null,
                'warranty_expiry' => $warrantyExpiry !== '' ? date('Y-m-d', strtotime($warrantyExpiry)) : null,
                'condition' => $condition,
                'status' => $status,
                'lifecycle_stage' => $lifecycleStage,
                'notes' => $get('notes') ?: null,
            ];
        }

        fclose($handle);

        return [
            'total_rows' => $totalRows,
            'valid_rows' => $validRows,
            'errors' => $errors,
        ];
    }
}
