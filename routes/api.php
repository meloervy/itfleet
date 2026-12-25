<?php

use App\Http\Controllers\Api\V1\AssetApiController;
use App\Http\Controllers\Api\V1\DiscoveryApiController;
use App\Http\Controllers\Api\V1\OpenApiController;
use App\Http\Controllers\Api\V1\StockroomApiController;
use Illuminate\Support\Facades\Route;

Route::get('/v1/openapi.json', [OpenApiController::class, 'show'])->name('api.v1.openapi');

Route::prefix('v1')
    ->middleware(['auth:sanctum', 'active', 'throttle:api', 'role:admin,manager,technician,viewer'])
    ->group(function (): void {
        Route::middleware('ability:assets:read')->group(function (): void {
            Route::get('/assets', [AssetApiController::class, 'index']);
            Route::get('/assets/{device}', [AssetApiController::class, 'show'])->whereNumber('device');
        });

        Route::middleware(['role:admin,manager', 'ability:assets:write', 'idempotent'])->group(function (): void {
            Route::post('/assets', [AssetApiController::class, 'store']);
            Route::put('/assets/{device}', [AssetApiController::class, 'update'])->whereNumber('device');
            Route::post('/assets/{device}/lifecycle', [AssetApiController::class, 'transitionLifecycle'])->whereNumber('device');
        });

        Route::middleware(['role:admin,manager', 'ability:discovery:write', 'idempotent'])->group(function (): void {
            Route::post('/discovery/ingest', [DiscoveryApiController::class, 'ingest']);
            Route::post('/discovery/batch', [DiscoveryApiController::class, 'batch']);
        });

        Route::middleware(['role:admin,manager,technician', 'ability:assets:write', 'idempotent'])->group(function (): void {
            Route::post('/assets/audit-scan', [AssetApiController::class, 'auditScan']);
        });

        Route::middleware('ability:stockrooms:read')->group(function (): void {
            Route::get('/stockrooms', [StockroomApiController::class, 'index']);
            Route::get('/stockrooms/{stockroom}', [StockroomApiController::class, 'show'])->whereNumber('stockroom');
        });

        Route::middleware(['role:admin,manager,viewer', 'ability:audit:read'])->group(function (): void {
            Route::get('/audit-logs', [StockroomApiController::class, 'auditLogs']);
        });
    });
