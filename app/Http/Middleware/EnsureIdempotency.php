<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class EnsureIdempotency
{
    private const MUTATING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

    /**
     * Enforce Idempotency-Key replay semantics on mutating API requests using atomic reservation.
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! in_array($request->method(), self::MUTATING_METHODS, true)) {
            return $next($request);
        }

        $key = trim((string) $request->header('Idempotency-Key', ''));
        if ($key === '') {
            return $next($request);
        }

        if (strlen($key) > 128) {
            return response()->json(['message' => 'Idempotency-Key must not exceed 128 characters.'], 422);
        }

        $scopedKey = ($request->user()?->id ?? 'anon').':'.$key;

        try {
            DB::table('api_idempotency_keys')->insert([
                'key' => $scopedKey,
                'user_id' => $request->user()?->id,
                'method' => $request->method(),
                'path' => $request->path(),
                'status_code' => 0,
                'response_body' => '',
                'created_at' => now(),
            ]);
        } catch (QueryException $e) {
            $existing = DB::table('api_idempotency_keys')->where('key', $scopedKey)->first();

            if (! $existing) {
                throw $e;
            }

            if ($existing->method !== $request->method() || $existing->path !== $request->path()) {
                return response()->json([
                    'message' => 'Idempotency-Key was previously used for a different endpoint or HTTP method.',
                ], 409);
            }

            if ((int) $existing->status_code === 0) {
                return response()->json([
                    'message' => 'A request with this Idempotency-Key is currently being processed.',
                ], 409);
            }

            return response($existing->response_body, (int) $existing->status_code, [
                'Content-Type' => 'application/json',
                'X-Idempotency-Replayed' => 'true',
            ]);
        }

        try {
            $response = $next($request);
        } catch (Throwable $e) {
            DB::table('api_idempotency_keys')->where('key', $scopedKey)->delete();

            throw $e;
        }

        if ($response->getStatusCode() >= 500) {
            DB::table('api_idempotency_keys')->where('key', $scopedKey)->delete();

            return $response;
        }

        DB::table('api_idempotency_keys')
            ->where('key', $scopedKey)
            ->update([
                'status_code' => $response->getStatusCode(),
                'response_body' => (string) $response->getContent(),
            ]);

        return $response;
    }
}
