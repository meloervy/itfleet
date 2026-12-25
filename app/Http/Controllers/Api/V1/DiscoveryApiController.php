<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Jobs\ProcessDiscoveryBatchJob;
use App\Services\Discovery\AssetDiscoveryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DiscoveryApiController extends Controller
{
    public function ingest(Request $request, AssetDiscoveryService $discoveryService): JsonResponse
    {
        $validated = $request->validate([
            'source' => ['required', 'in:mdm,edr,agent,network,manual'],
            'asset_uuid' => ['nullable', 'string', 'max:36'],
            'asset_tag' => ['nullable', 'string', 'max:50'],
            'serial_number' => ['nullable', 'string', 'max:100'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'device_type' => ['nullable', 'in:laptop,desktop,monitor,mobile,peripheral'],
            'brand' => ['nullable', 'string', 'max:100'],
            'model' => ['nullable', 'string', 'max:100'],
            'location' => ['nullable', 'string', 'max:150'],
            'stockroom_id' => ['nullable', 'integer', 'exists:stockrooms,id'],
            'cpu' => ['nullable', 'string', 'max:150'],
            'cpu_tier' => ['nullable', 'in:entry,mid,high,workstation'],
            'ram_gb' => ['nullable', 'integer', 'min:1'],
            'storage_type' => ['nullable', 'in:HDD,SSD'],
            'storage_gb' => ['nullable', 'integer', 'min:1'],
            'gpu' => ['nullable', 'string', 'max:150'],
            'gpu_tier' => ['nullable', 'in:none,integrated,dedicated-entry,dedicated-high'],
            'specifications' => ['nullable', 'array'],
            'software_info' => ['nullable', 'array'],
            'system_status' => ['nullable', 'array'],
            'identification_info' => ['nullable', 'array'],
        ]);

        if (empty($validated['serial_number']) && empty($validated['asset_uuid']) && empty($validated['asset_tag'])) {
            return response()->json([
                'message' => 'At least one matching key (serial_number, asset_uuid, or asset_tag) is required.',
            ], 422);
        }

        $result = $discoveryService->ingest($validated);

        return response()->json([
            'action' => $result['action'],
            'reconciled' => $result['reconciled'],
            'decisions' => $result['decisions'],
            'data' => $result['device'],
        ], $result['action'] === 'created' ? 201 : 200);
    }

    public function batch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'records' => ['required', 'array', 'min:1', 'max:500'],
            'records.*.source' => ['required', 'in:mdm,edr,agent,network,manual'],
            'records.*.serial_number' => ['nullable', 'string', 'max:100'],
            'records.*.asset_uuid' => ['nullable', 'string', 'max:36'],
            'records.*.asset_tag' => ['nullable', 'string', 'max:50'],
            'records.*.device_type' => ['nullable', 'in:laptop,desktop,monitor,mobile,peripheral'],
            'records.*.brand' => ['nullable', 'string', 'max:100'],
            'records.*.model' => ['nullable', 'string', 'max:100'],
        ]);

        ProcessDiscoveryBatchJob::dispatch($validated['records']);

        return response()->json([
            'message' => 'Discovery batch queued for ingestion.',
            'queued_count' => count($validated['records']),
        ], 202);
    }
}
