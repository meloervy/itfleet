<?php

namespace App\Enums;

enum DeviceLifecycleStage: string
{
    case Acquisition = 'acquisition';
    case Deployment = 'deployment';
    case Reclaimed = 'reclaimed';
    case Maintenance = 'maintenance';
    case Retirement = 'retirement';

    /**
     * Valid target lifecycle stages from the current stage.
     *
     * @return list<self>
     */
    public function allowedTransitions(): array
    {
        return match ($this) {
            self::Acquisition => [self::Deployment, self::Reclaimed, self::Maintenance, self::Retirement],
            self::Deployment => [self::Maintenance, self::Reclaimed, self::Retirement],
            self::Reclaimed => [self::Deployment, self::Maintenance, self::Retirement],
            self::Maintenance => [self::Deployment, self::Reclaimed, self::Retirement],
            self::Retirement => [],
        };
    }

    /**
     * Determine whether transitioning to the given target stage is permitted.
     */
    public function canTransitionTo(self $target): bool
    {
        return in_array($target, $this->allowedTransitions(), true);
    }

    /**
     * Human-readable stage label.
     */
    public function label(): string
    {
        return match ($this) {
            self::Acquisition => 'Acquisition',
            self::Deployment => 'Deployment',
            self::Reclaimed => 'Reclaimed',
            self::Maintenance => 'Maintenance',
            self::Retirement => 'Retirement',
        };
    }
}
