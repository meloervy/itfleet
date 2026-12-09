<?php

use App\Http\Controllers\Api\V1\AssetApiController;
use App\Http\Controllers\Api\V1\DiscoveryApiController;
use App\Http\Controllers\Api\V1\OpenApiController;
use App\Http\Controllers\Api\V1\StockroomApiController;
use Illuminate\Support\Facades\Route;

Route::get('/v1/openapi.json', [OpenApiController::class, 'show'])->name('api.v1.openapi');

Route::prefix('v1')
    ->middleware(['auth:sanctum', 'throttle:api'])
    ->group(function (): void {
        Route::get('/assets', [AssetApiController::class, 'index']);
        Route::get('/assets/{device}', [AssetApiController::class, 'show'])->whereNumber('device');

        Route::middleware('role:admin,manager')->group(function (): void {
            Route::post('/assets', [AssetApiController::class, 'store'])->middleware('idempotent');
            Route::put('/assets/{device}', [AssetApiController::class, 'update'])
                ->whereNumber('device')
                ->middleware('idempotent');
            Route::post('/assets/{device}/lifecycle', [AssetApiController::class, 'transitionLifecycle'])
                ->whereNumber('device')
                ->middleware('idempotent');
            Route::post('/discovery/ingest', [DiscoveryApiController::class, 'ingest'])->middleware('idempotent');
            Route::post('/discovery/batch', [DiscoveryApiController::class, 'batch'])->middleware('idempotent');
        });

        Route::middleware('role:admin,manager,technician')->group(function (): void {
            Route::post('/assets/audit-scan', [AssetApiController::class, 'auditScan'])->middleware('idempotent');
        });

        Route::get('/stockrooms', [StockroomApiController::class, 'index']);
        Route::get('/stockrooms/{stockroom}', [StockroomApiController::class, 'show'])->whereNumber('stockroom');

        Route::middleware('role:admin,manager,viewer')->group(function (): void {
            Route::get('/audit-logs', [StockroomApiController::class, 'auditLogs']);
        });
    });
