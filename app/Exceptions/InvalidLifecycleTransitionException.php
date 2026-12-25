<?php

namespace App\Exceptions;

use RuntimeException;

class InvalidLifecycleTransitionException extends RuntimeException
{
    public function __construct(
        public readonly string $fromStage,
        public readonly string $toStage,
        ?string $message = null,
    ) {
        parent::__construct($message ?? "Invalid lifecycle transition from '{$fromStage}' to '{$toStage}'.");
    }
}
