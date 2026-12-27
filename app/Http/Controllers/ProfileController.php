<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Http\Requests\ProfileUpdateRequest;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Redirect;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Display the user's profile form.
     */
    public function edit(Request $request): Response
    {
        return Inertia::render('Profile/Edit', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => session('status'),
            'api_tokens' => $request->user()
                ->tokens()
                ->latest()
                ->get(['id', 'name', 'abilities', 'last_used_at', 'created_at']),
            'new_token' => session('plain_text_token'),
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $allowedExtensions = ['png', 'jpg', 'jpeg', 'webp', 'gif'];

        if ($request->hasFile('avatar_file')) {
            $file = $request->file('avatar_file');
            $guessedExt = strtolower((string) $file->extension());
            $ext = in_array($guessedExt, $allowedExtensions, true) ? $guessedExt : null;

            if ($ext === null) {
                throw ValidationException::withMessages([
                    'avatar_file' => 'Only PNG, JPG, JPEG, WebP, or GIF image files are allowed.',
                ]);
            }

            $filename = 'user_'.time().'_'.Str::random(8).'.'.$ext;
            $destination = public_path('user/uploads');
            if (! file_exists($destination)) {
                mkdir($destination, 0755, true);
            }
            $file->move($destination, $filename);
            $validated['avatar'] = 'public/user/uploads/'.$filename;
        } elseif (array_key_exists('avatar', $validated) && is_string($validated['avatar'])) {
            $validated['avatar'] = trim($validated['avatar']);
        }

        unset($validated['avatar_file']);

        $request->user()->fill($validated);

        if ($request->user()->isDirty('email')) {
            $request->user()->email_verified_at = null;
        }

        $request->user()->save();

        return Redirect::route('profile.edit')->with('status', 'profile-updated')->with('success', 'Profile information updated successfully.');
    }

    /**
     * Delete the user's account.
     */
    public function destroy(Request $request): RedirectResponse
    {
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user = $request->user();

        if (
            $user->isAdmin()
            && User::where('role', UserRole::Admin->value)->where('is_active', true)->count() <= 1
        ) {
            return Redirect::back()->with('error', 'Cannot delete the last active IT Administrator account.');
        }

        $userId = $user->id;
        $userName = $user->name;
        $userEmail = $user->email;
        $userRole = $user->role?->value ?? (is_string($user->role) ? $user->role : 'user');
        $ipAddress = $request->ip();

        $user->tokens()->delete();

        Auth::logout();

        $user->delete();

        AuditLog::create([
            'user_id' => null,
            'actor_name' => $userName,
            'actor_role' => $userRole,
            'category' => 'rbac',
            'action' => 'user.self_deleted',
            'subject_type' => 'User',
            'subject_id' => $userId,
            'subject_label' => "{$userName} ({$userEmail})",
            'summary' => "User {$userName} ({$userEmail}) deleted their own account",
            'metadata' => null,
            'ip_address' => $ipAddress,
            'created_at' => now(),
        ]);

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return Redirect::to('/');
    }
}
