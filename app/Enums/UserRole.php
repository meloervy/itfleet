<?php

namespace App\Enums;

enum UserRole: string
{
    case Admin = 'admin';
    case Technician = 'technician';
    case Viewer = 'viewer';
    case Employee = 'employee';

    /**
     * Human-readable display title.
     */
    public function title(): string
    {
        return match ($this) {
            self::Admin => 'IT Administrator',
            self::Technician => 'Hardware Technician',
            self::Viewer => 'IT Auditor',
            self::Employee => 'Employee',
        };
    }

    /**
     * Determine if this role can manage assets (create/edit/delete devices, employees, role profiles).
     */
    public function canManageAssets(): bool
    {
        return $this === self::Admin;
    }

    /**
     * Determine if this role can perform maintenance operations.
     */
    public function canPerformMaintenance(): bool
    {
        return in_array($this, [self::Admin, self::Technician], true);
    }

    /**
     * Determine if this role can trigger AI matching and assignments.
     */
    public function canMatch(): bool
    {
        return $this === self::Admin;
    }
}
