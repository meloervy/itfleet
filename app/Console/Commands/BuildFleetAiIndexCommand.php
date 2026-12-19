<?php

namespace App\Console\Commands;

use App\Services\FleetAssistant\FleetIndexService;
use Illuminate\Console\Command;

class BuildFleetAiIndexCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'itfleet:build-ai-index';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Build or refresh the pre-indexed JSON file for Fleet Assistant (Gemini AI)';

    /**
     * Execute the console command.
     */
    public function handle(FleetIndexService $indexService): int
    {
        $index = $indexService->getMasterIndex(forceRefresh: true);
        $stats = $indexService->getIndexStats();

        $summary = $index['summary'] ?? [];
        $devicesCount = (int) ($summary['devices']['total'] ?? 0);
        $employeesCount = (int) ($summary['employees']['total'] ?? 0);
        $stockroomsCount = (int) ($summary['stockrooms']['total'] ?? 0);

        $this->info("Fleet AI JSON index built at {$stats['path']} ({$stats['size_kb']} KB).");
        $this->line("Indexed {$devicesCount} devices, {$employeesCount} employees, {$stockroomsCount} stockrooms (fingerprint: {$stats['fingerprint']}).");

        return self::SUCCESS;
    }
}
