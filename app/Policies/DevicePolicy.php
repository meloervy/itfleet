<?php

namespace App\Policies;

use App\Models\Device;
use App\Models\User;

class DevicePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Device $device): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, Device $device): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, Device $device): bool
    {
        return $user->isAdmin();
    }

    public function exportPdf(User $user): bool
    {
        return $user->isAdmin();
    }

    public function exportCsv(User $user): bool
    {
        return $user->isAdmin();
    }

    public function updateLifecycle(User $user, Device $device): bool
    {
        return $user->isAdmin();
    }

    public function reclaim(User $user, Device $device): bool
    {
        return $user->isAdmin();
    }

    public function retire(User $user, Device $device): bool
    {
        return $user->isAdmin();
    }
}
