<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\User;
use App\Notifications\ItamAlertNotification;
use App\Services\AuditLogService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class UserManagementController extends Controller
{
    public function index(Request $request): Response
    {
        $query = User::query();

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('department', 'like', "%{$search}%")
                    ->orWhere('job_title', 'like', "%{$search}%");
            });
        }

        if ($request->filled('role')) {
            $query->where('role', (string) $request->input('role'));
        }

        if ($request->filled('status')) {
            $status = (string) $request->input('status');
            if ($status === 'active') {
                $query->where('is_active', true);
            } elseif ($status === 'inactive') {
                $query->where('is_active', false);
            }
        }

        $users = $query->orderByDesc('is_active')
            ->orderBy('role')
            ->orderBy('name')
            ->get();

        $stats = [
            'total_users' => User::count(),
            'active_users' => User::where('is_active', true)->count(),
            'admins_count' => User::where('role', UserRole::Admin->value)->where('is_active', true)->count(),
            'inactive_users' => User::where('is_active', false)->count(),
        ];

        $roleMatrix = [
            [
                'capability' => 'Hardware Inventory & Lifecycle CRUD',
                'admin' => true,
                'manager' => true,
                'technician' => false,
                'viewer' => false,
            ],
            [
                'capability' => 'Check-In / Check-Out & Custody Transfers',
                'admin' => true,
                'manager' => true,
                'technician' => false,
                'viewer' => false,
            ],
            [
                'capability' => 'Procurement, Vendors & PO Receiving',
                'admin' => true,
                'manager' => true,
                'technician' => false,
                'viewer' => false,
            ],
            [
                'capability' => 'Financial Valuation & Spend Visibility',
                'admin' => true,
                'manager' => true,
                'technician' => false,
                'viewer' => true,
            ],
            [
                'capability' => 'Hardware Maintenance & Repair Logging',
                'admin' => true,
                'manager' => true,
                'technician' => true,
                'viewer' => false,
            ],
            [
                'capability' => 'AI Match Pipeline & Bridge Swaps',
                'admin' => true,
                'manager' => true,
                'technician' => false,
                'viewer' => false,
            ],
            [
                'capability' => 'Audit Log Inspection & CSV Export',
                'admin' => true,
                'manager' => true,
                'technician' => false,
                'viewer' => true,
            ],
            [
                'capability' => 'RBAC User & Role Governance',
                'admin' => true,
                'manager' => false,
                'technician' => false,
                'viewer' => false,
            ],
        ];

        return Inertia::render('Admin/Users/Index', [
            'users' => $users,
            'stats' => $stats,
            'role_matrix' => $roleMatrix,
            'filters' => [
                'search' => (string) $request->input('search', ''),
                'role' => (string) $request->input('role', ''),
                'status' => (string) $request->input('status', ''),
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'role' => ['required', Rule::in(array_column(UserRole::cases(), 'value'))],
            'department' => ['nullable', 'string', 'max:120'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
        ]);

        $createdUser = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
            'is_active' => true,
            'department' => $validated['department'] ?? null,
            'job_title' => $validated['job_title'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'email_verified_at' => now(),
        ]);

        AuditLogService::record(
            category: 'rbac',
            action: 'user.created',
            summary: "Provisioned staff account {$createdUser->name} ({$createdUser->email}) with role {$validated['role']}",
            subject: $createdUser,
            subjectLabel: "{$createdUser->name} ({$createdUser->email})",
            metadata: ['role' => $validated['role'], 'department' => $createdUser->department],
            request: $request,
        );

        return redirect()->back()->with('success', "User account {$createdUser->name} created.");
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'role' => ['required', Rule::in(array_column(UserRole::cases(), 'value'))],
            'department' => ['nullable', 'string', 'max:120'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'password' => ['nullable', 'confirmed', Password::defaults()],
        ]);

        $previousRole = $user->role?->value ?? (string) $user->role;

        if ($request->user()?->id === $user->id && $validated['role'] !== UserRole::Admin->value) {
            return redirect()->back()->with('error', 'You cannot demote your own administrator role.');
        }

        if (
            $previousRole === UserRole::Admin->value
            && $validated['role'] !== UserRole::Admin->value
            && User::where('role', UserRole::Admin->value)->where('is_active', true)->count() <= 1
        ) {
            return redirect()->back()->with('error', 'Cannot demote the last active IT Administrator.');
        }

        $updates = [
            'name' => $validated['name'],
            'email' => $validated['email'],
            'role' => $validated['role'],
            'department' => $validated['department'] ?? null,
            'job_title' => $validated['job_title'] ?? null,
            'phone' => $validated['phone'] ?? null,
        ];

        if (! empty($validated['password'])) {
            $updates['password'] = Hash::make($validated['password']);
        }

        $user->update($updates);

        AuditLogService::record(
            category: 'rbac',
            action: $previousRole !== $validated['role'] ? 'user.role_updated' : 'user.updated',
            summary: $previousRole !== $validated['role']
                ? "Changed role for {$user->name} from {$previousRole} to {$validated['role']}"
                : "Updated account profile for {$user->name}",
            subject: $user,
            subjectLabel: "{$user->name} ({$user->email})",
            metadata: [
                'previous_role' => $previousRole,
                'new_role' => $validated['role'],
                'password_reset' => ! empty($validated['password']),
            ],
            request: $request,
        );

        return redirect()->back()->with('success', "Account {$user->name} updated.");
    }

    public function toggleActive(Request $request, User $user): RedirectResponse
    {
        if ($request->user()?->id === $user->id) {
            return redirect()->back()->with('error', 'You cannot deactivate your own active session account.');
        }

        $nextActive = ! $user->is_active;

        if (
            ! $nextActive
            && $user->role === UserRole::Admin
            && User::where('role', UserRole::Admin->value)->where('is_active', true)->count() <= 1
        ) {
            return redirect()->back()->with('error', 'Cannot deactivate the last active IT Administrator.');
        }

        $user->update(['is_active' => $nextActive]);

        $heldSummary = null;
        if (! $nextActive) {
            $user->tokens()->delete();

            if (Schema::hasTable('sessions')) {
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }

            $linkedEmployee = $user->employee()
                ->with(['activeAssignments.device:id,asset_tag', 'activeLicenseAssignments:id,employee_id,software_license_id'])
                ->first();

            if ($linkedEmployee) {
                $heldTags = $linkedEmployee->activeAssignments
                    ->map(fn ($a) => $a->device?->asset_tag)
                    ->filter()
                    ->values()
                    ->all();
                $heldLicenseCount = $linkedEmployee->activeLicenseAssignments->count();

                if ($heldTags !== [] || $heldLicenseCount > 0) {
                    $heldSummary = sprintf(
                        ' Flagged for reclamation: %d hardware asset(s)%s and %d software license seat(s).',
                        count($heldTags),
                        $heldTags !== [] ? ' ('.implode(', ', $heldTags).')' : '',
                        $heldLicenseCount
                    );

                    $recipients = User::query()
                        ->where('is_active', true)
                        ->whereIn('role', [UserRole::Admin->value, UserRole::Manager->value])
                        ->get();

                    if ($recipients->isNotEmpty()) {
                        Notification::send($recipients, new ItamAlertNotification(
                            alertType: 'rbac.deactivated_user_holds_assets',
                            severity: 'warning',
                            title: "Reclaim Assets: {$linkedEmployee->name} Deactivated",
                            message: "Account {$user->email} was deactivated while holding ".count($heldTags)." device(s) and {$heldLicenseCount} software license seat(s).",
                            actionUrl: '/employees?search='.urlencode($linkedEmployee->name),
                            metadata: [
                                'employee_id' => $linkedEmployee->id,
                                'asset_tags' => $heldTags,
                                'license_count' => $heldLicenseCount,
                            ],
                        ));
                    }

                    AuditLogService::record(
                        category: 'custody',
                        action: 'custody.reclamation_flagged',
                        summary: "Flagged {$linkedEmployee->name} for asset reclamation after user deactivation (".count($heldTags)." devices, {$heldLicenseCount} licenses)",
                        subject: $linkedEmployee,
                        subjectLabel: $linkedEmployee->name,
                        metadata: [
                            'deactivated_user_id' => $user->id,
                            'asset_tags' => $heldTags,
                            'license_count' => $heldLicenseCount,
                        ],
                        request: $request,
                    );
                }
            }
        }

        AuditLogService::record(
            category: 'rbac',
            action: $nextActive ? 'user.activated' : 'user.deactivated',
            summary: ($nextActive ? 'Reactivated' : 'Deactivated')." staff account {$user->name} ({$user->email})",
            subject: $user,
            subjectLabel: "{$user->name} ({$user->email})",
            metadata: ['is_active' => $nextActive, 'role' => $user->role?->value],
            request: $request,
        );

        return redirect()->back()->with('success', $nextActive
            ? "{$user->name} has been reactivated."
            : "{$user->name} has been deactivated.".($heldSummary ?? ''));
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($request->user()?->id === $user->id) {
            return redirect()->back()->with('error', 'You cannot delete your own account from user management.');
        }

        if (
            $user->role === UserRole::Admin
            && $user->is_active
            && User::where('role', UserRole::Admin->value)->where('is_active', true)->count() <= 1
        ) {
            return redirect()->back()->with('error', 'Cannot delete the last active IT Administrator.');
        }

        $label = "{$user->name} ({$user->email})";
        $roleValue = $user->role?->value;
        $user->delete();

        AuditLogService::record(
            category: 'rbac',
            action: 'user.deleted',
            summary: "Deleted staff account {$label}",
            subjectLabel: $label,
            metadata: ['role' => $roleValue],
            request: $request,
        );

        return redirect()->back()->with('success', "Deleted staff account {$label}.");
    }
}
