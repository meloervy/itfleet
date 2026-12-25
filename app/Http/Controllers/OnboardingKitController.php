<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\OnboardingKit;
use App\Services\AuditLogService;
use App\Services\Onboarding\OnboardingKitService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class OnboardingKitController extends Controller
{
    public function index(): JsonResponse
    {
        $kits = OnboardingKit::with('roleProfile:id,name')
            ->orderBy('name')
            ->get();

        return response()->json(['data' => $kits]);
    }

    public function store(Request $request): JsonResponse|RedirectResponse
    {
        $validated = $this->validateKit($request);

        $kit = OnboardingKit::create($validated);

        AuditLogService::record(
            category: 'system',
            action: 'onboarding_kit.created',
            summary: "Created onboarding kit '{$kit->name}'",
            subject: $kit,
            subjectLabel: $kit->name,
            request: $request,
        );

        if ($request->wantsJson()) {
            return response()->json(['data' => $kit->fresh('roleProfile:id,name')], 201);
        }

        return back()->with('success', "Onboarding kit '{$kit->name}' created.");
    }

    public function update(Request $request, OnboardingKit $onboardingKit): JsonResponse|RedirectResponse
    {
        $validated = $this->validateKit($request, $onboardingKit->id);

        $onboardingKit->update($validated);

        if ($request->wantsJson()) {
            return response()->json(['data' => $onboardingKit->fresh('roleProfile:id,name')]);
        }

        return back()->with('success', "Onboarding kit '{$onboardingKit->name}' updated.");
    }

    public function destroy(Request $request, OnboardingKit $onboardingKit): JsonResponse|RedirectResponse
    {
        $name = $onboardingKit->name;
        $onboardingKit->delete();

        if ($request->wantsJson()) {
            return response()->json(['deleted' => true]);
        }

        return back()->with('success', "Onboarding kit '{$name}' deleted.");
    }

    public function provision(
        Request $request,
        OnboardingKit $onboardingKit,
        OnboardingKitService $kitService
    ): JsonResponse|RedirectResponse {
        $validated = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'compute_device_id' => ['nullable', 'integer', 'exists:devices,id'],
        ]);

        if (! $onboardingKit->is_active) {
            $message = "Onboarding kit '{$onboardingKit->name}' is inactive.";
            if ($request->wantsJson()) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $employee = Employee::findOrFail((int) $validated['employee_id']);

        try {
            $result = $kitService->provisionKit(
                $onboardingKit,
                $employee,
                ['compute_device_id' => $validated['compute_device_id'] ?? null],
                $request->user()?->id,
            );
        } catch (InvalidArgumentException $e) {
            if ($request->wantsJson()) {
                return response()->json(['message' => $e->getMessage()], 422);
            }

            return back()->with('error', $e->getMessage());
        }

        if ($request->wantsJson()) {
            return response()->json($result);
        }

        return back()->with('success', $result['message']);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateKit(Request $request, ?int $ignoreId = null): array
    {
        $nameRule = Rule::unique('onboarding_kits', 'name');
        if ($ignoreId !== null) {
            $nameRule = $nameRule->ignore($ignoreId);
        }

        return $request->validate([
            'name' => ['required', 'string', 'max:150', $nameRule],
            'role_profile_id' => ['nullable', 'integer', 'exists:role_profiles,id'],
            'description' => ['nullable', 'string', 'max:1000'],
            'include_compute_device' => ['boolean'],
            'accessory_device_types' => ['nullable', 'array'],
            'accessory_device_types.*' => ['string', Rule::in(['monitor', 'mobile', 'peripheral'])],
            'software_license_ids' => ['nullable', 'array'],
            'software_license_ids.*' => ['integer', 'exists:software_licenses,id'],
            'consumable_items' => ['nullable', 'array'],
            'consumable_items.*.consumable_id' => ['required', 'integer', 'exists:consumables,id'],
            'consumable_items.*.quantity' => ['required', 'integer', 'min:1', 'max:50'],
            'is_active' => ['boolean'],
        ]);
    }
}
