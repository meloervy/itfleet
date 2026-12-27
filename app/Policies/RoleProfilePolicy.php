<?php

namespace App\Policies;

use App\Models\RoleProfile;
use App\Models\User;

class RoleProfilePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, RoleProfile $roleProfile): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, RoleProfile $roleProfile): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, RoleProfile $roleProfile): bool
    {
        return $user->isAdmin();
    }
}
