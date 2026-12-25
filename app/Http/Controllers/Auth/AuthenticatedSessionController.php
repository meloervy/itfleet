<?php

namespace App\Http\Controllers\Auth;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Services\DemoPresetService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;

class AuthenticatedSessionController extends Controller
{
    /**
     * Display the login view.
     */
    public function create(DemoPresetService $demoPresetService): Response
    {
        $demoEnabled = (bool) config('itam.demo_mode');
        $demoPayload = [
            'enabled' => false,
            'active_preset' => null,
            'presets' => [],
        ];

        if ($demoEnabled) {
            $demoPresetService->ensureDemoUsers();
            $demoPayload = [
                'enabled' => true,
                'active_preset' => $demoPresetService->getActivePreset(),
                'presets' => array_values(DemoPresetService::presets()),
            ];
        }

        return Inertia::render('Auth/Login', [
            'canResetPassword' => Route::has('password.request'),
            'canRegister' => (bool) config('itam.allow_self_registration'),
            'status' => session('status'),
            'showDemoLogin' => $demoEnabled || app()->environment('local'),
            'demo' => $demoPayload,
        ]);
    }

    /**
     * Handle an incoming authentication request.
     */
    public function store(LoginRequest $request): RedirectResponse
    {
        $request->authenticate();

        $request->session()->regenerate();

        if ($request->user()?->role === UserRole::Employee) {
            return redirect()->intended(route('self-service.index', absolute: false));
        }

        return redirect()->intended(route('dashboard', absolute: false));
    }

    /**
     * Destroy an authenticated session.
     */
    public function destroy(Request $request): RedirectResponse
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();

        $request->session()->regenerateToken();

        return config('itam.demo_mode') ? redirect()->route('login') : redirect('/');
    }
}
