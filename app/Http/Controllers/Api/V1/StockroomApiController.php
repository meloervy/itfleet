<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Stockroom;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockroomApiController extends Controller
{
    public function index(): JsonResponse
    {
        $stockrooms = Stockroom::query()
            ->withCount([
                'devices',
                'devices as available_devices_count' => fn ($q) => $q
                    ->where('status', 'available')
                    ->whereNotIn('condition', ['needs_repair', 'retired']),
            ])
            ->orderBy('name')
            ->get()
            ->map(function (Stockroom $stockroom): array {
                $available = (int) $stockroom->available_devices_count;

                return [
                    ...$stockroom->toArray(),
                    'is_low_stock' => $stockroom->is_active && $available < $stockroom->min_stock_threshold,
                ];
            });

        return response()->json(['data' => $stockrooms]);
    }

    public function show(Stockroom $stockroom): JsonResponse
    {
        $stockroom->loadCount([
            'devices',
            'devices as available_devices_count' => fn ($q) => $q
                ->where('status', 'available')
                ->whereNotIn('condition', ['needs_repair', 'retired']),
        ]);

        return response()->json([
            'data' => [
                ...$stockroom->toArray(),
                'is_low_stock' => $stockroom->is_active && $stockroom->available_devices_count < $stockroom->min_stock_threshold,
            ],
        ]);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $query = AuditLog::query();

        if ($request->filled('category')) {
            $query->where('category', (string) $request->input('category'));
        }

        return response()->json(
            $query->orderByDesc('created_at')
                ->orderByDesc('id')
                ->paginate((int) min(100, max(1, (int) $request->input('per_page', 25))))
        );
    }
}
