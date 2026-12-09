<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class OpenApiController extends Controller
{
    public function show(): JsonResponse
    {
        $idempotencyParam = [
            'name' => 'Idempotency-Key',
            'in' => 'header',
            'required' => false,
            'description' => 'Optional unique key (max 128 chars) to safely replay mutating requests.',
            'schema' => ['type' => 'string', 'maxLength' => 128],
        ];

        return response()->json([
            'openapi' => '3.1.0',
            'info' => [
                'title' => 'ITFleet Enterprise ITAM API',
                'version' => '1.0.0',
                'description' => 'Versioned Sanctum-authenticated REST API for hardware inventory, lifecycle transitions, stockroom barcode audits, and discovery ingestion.',
            ],
            'servers' => [
                ['url' => '/api/v1', 'description' => 'ITFleet API v1'],
            ],
            'security' => [
                ['bearerAuth' => []],
            ],
            'components' => [
                'securitySchemes' => [
                    'bearerAuth' => [
                        'type' => 'http',
                        'scheme' => 'bearer',
                        'bearerFormat' => 'Sanctum Token',
                    ],
                ],
            ],
            'paths' => [
                '/assets' => [
                    'get' => [
                        'summary' => 'List hardware assets',
                        'responses' => ['200' => ['description' => 'Paginated hardware assets']],
                    ],
                    'post' => [
                        'summary' => 'Register a new hardware asset',
                        'parameters' => [$idempotencyParam],
                        'responses' => ['201' => ['description' => 'Asset created']],
                    ],
                ],
                '/assets/{device}' => [
                    'get' => [
                        'summary' => 'Get hardware asset detail',
                        'responses' => ['200' => ['description' => 'Asset record with lifecycle & assignment']],
                    ],
                    'put' => [
                        'summary' => 'Update hardware asset attributes',
                        'parameters' => [$idempotencyParam],
                        'responses' => ['200' => ['description' => 'Asset updated']],
                    ],
                ],
                '/assets/{device}/lifecycle' => [
                    'post' => [
                        'summary' => 'Transition asset lifecycle stage (enforces state machine, INV-LIFE-01, INV-LIFE-02)',
                        'parameters' => [$idempotencyParam],
                        'responses' => [
                            '200' => ['description' => 'Lifecycle transitioned'],
                            '409' => ['description' => 'Invalid state transition'],
                            '422' => ['description' => 'Invariant validation failure'],
                        ],
                    ],
                ],
                '/assets/audit-scan' => [
                    'post' => [
                        'summary' => 'Record a mobile barcode/QR/serial physical stockroom audit scan',
                        'parameters' => [$idempotencyParam],
                        'responses' => [
                            '200' => ['description' => 'Audit scan logged'],
                            '404' => ['description' => 'Asset identifier not found'],
                        ],
                    ],
                ],
                '/discovery/ingest' => [
                    'post' => [
                        'summary' => 'Ingest and reconcile a single discovery payload using source precedence',
                        'parameters' => [$idempotencyParam],
                        'responses' => [
                            '200' => ['description' => 'Existing asset reconciled'],
                            '201' => ['description' => 'New asset discovered and created'],
                        ],
                    ],
                ],
                '/discovery/batch' => [
                    'post' => [
                        'summary' => 'Queue a batch of discovery payloads for serialized SQLite ingestion',
                        'parameters' => [$idempotencyParam],
                        'responses' => ['202' => ['description' => 'Batch queued']],
                    ],
                ],
                '/stockrooms' => [
                    'get' => [
                        'summary' => 'List physical/virtual stockrooms with availability counts',
                        'responses' => ['200' => ['description' => 'Stockroom list']],
                    ],
                ],
                '/stockrooms/{stockroom}' => [
                    'get' => [
                        'summary' => 'Get stockroom details and low-stock threshold status',
                        'responses' => ['200' => ['description' => 'Stockroom details']],
                    ],
                ],
                '/audit-logs' => [
                    'get' => [
                        'summary' => 'Query immutable audit trail events (Admin, Manager, Auditor)',
                        'responses' => ['200' => ['description' => 'Paginated audit logs']],
                    ],
                ],
            ],
        ]);
    }
}
