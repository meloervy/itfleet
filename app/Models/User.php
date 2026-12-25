<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password', 'role', 'is_active', 'department', 'region', 'job_title', 'phone', 'avatar', 'last_login_at'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The accessors to append to the model's array form.
     *
     * @var list<string>
     */
    protected $appends = ['role_title', 'avatar_url'];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => UserRole::class,
            'is_active' => 'boolean',
            'last_login_at' => 'datetime',
        ];
    }

    /**
     * Determine if the user is a super/system IT administrator.
     */
    public function isAdmin(): bool
    {
        return $this->role === UserRole::Admin;
    }

    /**
     * Determine if the user has an IT asset manager role.
     */
    public function isManager(): bool
    {
        return in_array($this->role, [UserRole::Admin, UserRole::Manager], true);
    }

    /**
     * Determine if the user is a hardware technician.
     */
    public function isTechnician(): bool
    {
        return in_array($this->role, [UserRole::Admin, UserRole::Manager, UserRole::Technician], true);
    }

    /**
     * Determine if the user is an end-user employee persona.
     */
    public function isEmployee(): bool
    {
        return $this->role === UserRole::Employee;
    }

    /**
     * Determine if the user may view financial valuation, pricing, and spend data.
     */
    public function canViewFinancials(): bool
    {
        return in_array($this->role, [UserRole::Admin, UserRole::Manager, UserRole::Viewer], true);
    }

    /**
     * Determine if the user may view enterprise audit logs.
     */
    public function canViewAuditLogs(): bool
    {
        return in_array($this->role, [UserRole::Admin, UserRole::Manager, UserRole::Viewer], true);
    }

    /**
     * Determine if the user may issue and manage Sanctum API tokens.
     */
    public function canManageApiTokens(): bool
    {
        return in_array($this->role, [UserRole::Admin, UserRole::Manager, UserRole::Technician, UserRole::Viewer], true);
    }

    /**
     * Linked employee directory profile for self-service portal access.
     */
    public function employee(): HasOne
    {
        return $this->hasOne(Employee::class);
    }

    /**
     * Check if user has a specific role.
     */
    public function hasRole(string|UserRole $role): bool
    {
        if ($role instanceof UserRole) {
            return $this->role === $role;
        }

        return $this->role === UserRole::tryFrom($role);
    }

    /**
     * Human-readable role title for display in UI.
     */
    public function getRoleTitleAttribute(): string
    {
        if (! empty($this->job_title)) {
            return $this->job_title;
        }

        return $this->role?->title() ?? 'Enterprise Staff';
    }

    /**
     * Resolve browser avatar URL.
     */
    public function getAvatarUrlAttribute(): ?string
    {
        if (empty($this->avatar)) {
            return null;
        }
        if (str_starts_with($this->avatar, 'http://') || str_starts_with($this->avatar, 'https://') || str_starts_with($this->avatar, '/')) {
            return $this->avatar;
        }
        if (str_starts_with($this->avatar, 'public/')) {
            return '/'.substr($this->avatar, 7);
        }

        return '/'.$this->avatar;
    }
}
