<?php

namespace App\Jobs;

use App\Services\Discovery\AssetDiscoveryService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

class ProcessDiscoveryBatchJob implements ShouldQueue
{
    use Queueable;

    /**
     * @param  array<int, array<string, mixed>>  $records
     */
    public function __construct(
        public array $records,
    ) {}

    public function handle(AssetDiscoveryService $discoveryService): void
    {
        DB::transaction(function () use ($discoveryService): void {
            foreach ($this->records as $record) {
                $discoveryService->ingest($record);
            }
        });
    }
}
