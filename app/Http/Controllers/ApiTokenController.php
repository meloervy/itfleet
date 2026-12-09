<?php

namespace App\Http\Controllers;

use App\Services\AuditLogService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ApiTokenController extends Controller
{
    public const AVAILABLE_ABILITIES = [
        'assets:read',
        'assets:write',
        'discovery:write',
        'stockrooms:read',
        'audit:read',
        '*',
    ];

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'abilities' => ['nullable', 'array'],
            'abilities.*' => ['string', 'in:'.implode(',', self::AVAILABLE_ABILITIES)],
        ]);

        $abilities = ! empty($validated['abilities']) ? array_values(array_unique($validated['abilities'])) : ['*'];
        $token = $request->user()->createToken($validated['name'], $abilities);

        AuditLogService::record(
            category: 'rbac',
            action: 'rbac.api_token_created',
            summary: "Issued Sanctum API token '{$validated['name']}'",
            subject: $request->user(),
            subjectLabel: $validated['name'],
            metadata: ['abilities' => $abilities],
            request: $request,
        );

        return redirect()
            ->route('profile.edit')
            ->with('plain_text_token', $token->plainTextToken)
            ->with('success', "API token '{$validated['name']}' created. Copy it now—it will not be shown again.");
    }

    public function destroy(Request $request, int $tokenId): RedirectResponse
    {
        $token = $request->user()->tokens()->where('id', $tokenId)->firstOrFail();
        $tokenName = $token->name;
        $token->delete();

        AuditLogService::record(
            category: 'rbac',
            action: 'rbac.api_token_revoked',
            summary: "Revoked Sanctum API token '{$tokenName}'",
            subject: $request->user(),
            subjectLabel: $tokenName,
            request: $request,
        );

        return redirect()
            ->route('profile.edit')
            ->with('success', "API token '{$tokenName}' revoked.");
    }
}
