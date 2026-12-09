<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class BackupSqliteCommand extends Command
{
    protected $signature = 'itam:backup-sqlite {--output= : Explicit path for the SQLite hot backup file} {--connection= : Database connection name to back up}';

    protected $description = 'Create an online SQLite hot backup using VACUUM INTO and prune older snapshots.';

    public function handle(): int
    {
        $connectionName = $this->option('connection')
            ? (string) $this->option('connection')
            : (string) config('database.default');
        if (config("database.connections.{$connectionName}.driver") !== 'sqlite') {
            $this->warn("Default database connection '{$connectionName}' is not SQLite; skipping backup.");

            return self::SUCCESS;
        }

        $dbPath = (string) config("database.connections.{$connectionName}.database");
        if ($dbPath === ':memory:' || $dbPath === '') {
            $this->warn('SQLite connection is in-memory; cannot write file backup via VACUUM INTO.');

            return self::SUCCESS;
        }

        $outputPath = $this->option('output')
            ? (string) $this->option('output')
            : storage_path('app/backups/itfleet-'.now()->format('Ymd-His').'.sqlite');

        File::ensureDirectoryExists(dirname($outputPath));

        if (File::exists($outputPath)) {
            File::delete($outputPath);
        }

        $escapedPath = str_replace("'", "''", $outputPath);
        DB::connection($connectionName)->statement("VACUUM INTO '{$escapedPath}'");

        if (! $this->option('output')) {
            $files = collect(File::files(dirname($outputPath)))
                ->filter(fn (\SplFileInfo $file): bool => str_ends_with($file->getFilename(), '.sqlite'))
                ->sortByDesc(fn (\SplFileInfo $file): int => $file->getMTime())
                ->values();

            foreach ($files->slice(24) as $oldFile) {
                File::delete($oldFile->getPathname());
            }
        }

        $this->info("SQLite hot backup created at {$outputPath}");

        return self::SUCCESS;
    }
}
