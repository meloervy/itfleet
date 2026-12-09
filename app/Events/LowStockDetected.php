<?php

namespace App\Events;

use App\Models\Stockroom;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class LowStockDetected
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public Stockroom $stockroom,
        public int $availableCount,
        public int $minThreshold,
    ) {}
}
