<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class DatabaseExplorerService
{
    public const MAX_QUERY_ROWS = 500;

    /**
     * Tables that are strictly read-only in both GUI CRUD and SQL terminal.
     *
     * @var array<int, string>
     */
    public const READ_ONLY_TABLES = [
        'audit_logs',
        'migrations',
        'password_reset_tokens',
        'personal_access_tokens',
        'sessions',
        'cache',
        'cache_locks',
        'jobs',
        'failed_jobs',
        'job_batches',
    ];

    /**
     * System/framework tables grouped separately from core ITAM tables.
     *
     * @var array<int, string>
     */
    public const SYSTEM_TABLES = [
        'migrations',
        'password_reset_tokens',
        'personal_access_tokens',
        'sessions',
        'cache',
        'cache_locks',
        'jobs',
        'failed_jobs',
        'job_batches',
        'agent_conversations',
        'agent_conversation_messages',
    ];

    /**
     * Sensitive columns always masked in query/table outputs.
     *
     * @var array<int, string>
     */
    public const MASKED_COLUMNS = [
        'password',
        'remember_token',
        'token',
        'secret',
        'signing_secret',
    ];

    /**
     * SQL keywords that are always prohibited in the web SQL terminal.
     *
     * @var array<int, string>
     */
    private const BLOCKED_KEYWORDS = [
        'DROP',
        'TRUNCATE',
        'ALTER',
        'CREATE',
        'ATTACH',
        'DETACH',
        'PRAGMA',
        'GRANT',
        'REVOKE',
        'VACUUM',
        'COPY',
        'REINDEX',
        'LOAD',
        'CALL',
        'EXEC',
        'EXECUTE',
    ];

    /**
     * List all tables in the active database with row counts and metadata.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listTables(): array
    {
        $driver = DB::getDriverName();
        $rawTables = Schema::getTables();
        $tables = [];

        foreach ($rawTables as $entry) {
            $name = is_array($entry) ? (string) ($entry['name'] ?? '') : (string) $entry;
            $schema = is_array($entry) ? ($entry['schema'] ?? null) : null;

            if ($name === '' || str_starts_with($name, 'sqlite_')) {
                continue;
            }

            if ($driver === 'pgsql' && $schema !== null && $schema !== 'public') {
                continue;
            }

            try {
                $rowCount = (int) DB::table($name)->count();
            } catch (Throwable) {
                $rowCount = 0;
            }

            $tables[] = [
                'name' => $name,
                'row_count' => $rowCount,
                'is_read_only' => $this->isReadOnlyTable($name),
                'is_system' => in_array($name, self::SYSTEM_TABLES, true),
                'group' => in_array($name, self::SYSTEM_TABLES, true) ? 'system' : 'itam',
            ];
        }

        usort($tables, function (array $a, array $b): int {
            if ($a['is_system'] !== $b['is_system']) {
                return $a['is_system'] ? 1 : -1;
            }

            return strcmp($a['name'], $b['name']);
        });

        return $tables;
    }

    /**
     * Check whether a table exists in the current database.
     */
    public function tableExists(string $table): bool
    {
        if (! preg_match('/^[A-Za-z0-9_]+$/', $table)) {
            return false;
        }

        foreach ($this->listTables() as $entry) {
            if ($entry['name'] === $table) {
                return true;
            }
        }

        return false;
    }

    public function isReadOnlyTable(string $table): bool
    {
        return in_array($table, self::READ_ONLY_TABLES, true);
    }

    /**
     * Introspect columns and primary key metadata for a given table.
     *
     * @return array{columns: array<int, array<string, mixed>>, primary_key: string|null}
     */
    public function describeTable(string $table): array
    {
        $this->assertTableExists($table);

        $rawColumns = Schema::getColumns($table);
        $primaryKey = $this->resolvePrimaryKey($table, $rawColumns);

        $columns = array_map(function (array $col) use ($primaryKey): array {
            $name = (string) $col['name'];

            return [
                'name' => $name,
                'type_name' => (string) ($col['type_name'] ?? $col['type'] ?? 'text'),
                'type' => (string) ($col['type'] ?? $col['type_name'] ?? 'text'),
                'nullable' => (bool) ($col['nullable'] ?? true),
                'default' => $col['default'] ?? null,
                'auto_increment' => (bool) ($col['auto_increment'] ?? false),
                'is_primary' => $name === $primaryKey,
                'is_masked' => in_array($name, self::MASKED_COLUMNS, true),
            ];
        }, $rawColumns);

        return [
            'columns' => $columns,
            'primary_key' => $primaryKey,
        ];
    }

    /**
     * Browse table rows with structured search, column filters, sorting, and pagination.
     *
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    public function browseTable(string $table, array $params = []): array
    {
        $this->assertTableExists($table);

        $schema = $this->describeTable($table);
        $columns = $schema['columns'];
        $columnNames = array_column($columns, 'name');
        $primaryKey = $schema['primary_key'];

        $perPage = max(10, min(100, (int) ($params['per_page'] ?? 25)));
        $page = max(1, (int) ($params['page'] ?? 1));
        $search = trim((string) ($params['search'] ?? ''));
        $filterCol = (string) ($params['filter_column'] ?? '');
        $filterOp = (string) ($params['filter_operator'] ?? 'contains');
        $filterVal = (string) ($params['filter_value'] ?? '');
        $sortCol = (string) ($params['sort_column'] ?? '');
        $sortDir = strtolower((string) ($params['sort_direction'] ?? 'desc')) === 'asc' ? 'asc' : 'desc';

        $query = DB::table($table);

        // Apply global search across non-masked columns.
        if ($search !== '') {
            $searchableCols = array_values(array_filter(
                $columns,
                fn (array $c): bool => ! $c['is_masked'] && $this->isSearchableColumnType($c['type_name'])
            ));

            if (! empty($searchableCols)) {
                $query->where(function ($sub) use ($searchableCols, $search): void {
                    foreach ($searchableCols as $col) {
                        $sub->orWhereLike($col['name'], "%{$search}%");
                    }
                });
            }
        }

        // Apply explicit column filter.
        if ($filterCol !== '' && in_array($filterCol, $columnNames, true) && ! in_array($filterCol, self::MASKED_COLUMNS, true)) {
            match ($filterOp) {
                '=' => $query->where($filterCol, '=', $filterVal),
                '!=' => $query->where($filterCol, '!=', $filterVal),
                '>' => $query->where($filterCol, '>', $filterVal),
                '>=' => $query->where($filterCol, '>=', $filterVal),
                '<' => $query->where($filterCol, '<', $filterVal),
                '<=' => $query->where($filterCol, '<=', $filterVal),
                'starts_with' => $query->whereLike($filterCol, "{$filterVal}%"),
                'is_null' => $query->whereNull($filterCol),
                'is_not_null' => $query->whereNotNull($filterCol),
                default => $query->whereLike($filterCol, "%{$filterVal}%"),
            };
        }

        // Determine sort column safely.
        if ($sortCol !== '' && in_array($sortCol, $columnNames, true)) {
            $query->orderBy($sortCol, $sortDir);
        } elseif ($primaryKey !== null) {
            $query->orderBy($primaryKey, $sortDir);
        }

        $total = (int) (clone $query)->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);

        $rawRows = $query->forPage($page, $perPage)->get();
        $rows = array_map(fn (object $row): array => $this->maskRow((array) $row), $rawRows->all());

        return [
            'table' => $table,
            'driver' => DB::getDriverName(),
            'is_read_only' => $this->isReadOnlyTable($table),
            'primary_key' => $primaryKey,
            'columns' => $columns,
            'rows' => $rows,
            'pagination' => [
                'total' => $total,
                'per_page' => $perPage,
                'current_page' => $page,
                'last_page' => $lastPage,
                'from' => $total > 0 ? (($page - 1) * $perPage) + 1 : 0,
                'to' => min($total, $page * $perPage),
            ],
        ];
    }

    /**
     * Insert a single row into a writable table with schema validation and audit logging.
     *
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    public function insertRow(string $table, array $values): array
    {
        $this->assertTableWritable($table);

        $schema = $this->describeTable($table);
        $payload = $this->sanitizeRowPayload($schema['columns'], $values, isInsert: true);

        if (empty($payload)) {
            throw new \InvalidArgumentException('No valid column values were provided for insertion.');
        }

        $primaryKey = $schema['primary_key'];
        $hasAutoIncrementPk = false;
        foreach ($schema['columns'] as $col) {
            if ($col['is_primary'] && $col['auto_increment']) {
                $hasAutoIncrementPk = true;
            }
        }

        $insertedId = DB::transaction(function () use ($table, $payload, $primaryKey, $hasAutoIncrementPk) {
            if ($primaryKey !== null && $hasAutoIncrementPk && ! array_key_exists($primaryKey, $payload)) {
                return DB::table($table)->insertGetId($payload, $primaryKey);
            }

            DB::table($table)->insert($payload);

            return $primaryKey !== null ? ($payload[$primaryKey] ?? null) : null;
        });

        $this->invalidateCachesIfRelevant($table);

        AuditLogService::record(
            category: 'database',
            action: 'database.row_created',
            summary: "Inserted row into {$table}".($insertedId !== null ? " (PK: {$insertedId})" : ''),
            subjectLabel: "{$table}".($insertedId !== null ? "#{$insertedId}" : ''),
            metadata: [
                'table' => $table,
                'primary_key' => $insertedId,
                'columns' => array_keys($payload),
            ],
        );

        return [
            'table' => $table,
            'id' => $insertedId,
        ];
    }

    /**
     * Update a single row by primary key in a writable table.
     *
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    public function updateRow(string $table, string|int $rowId, array $values): array
    {
        $this->assertTableWritable($table);

        $schema = $this->describeTable($table);
        $primaryKey = $schema['primary_key'];
        if ($primaryKey === null) {
            throw new \InvalidArgumentException("Table '{$table}' has no primary key and cannot be updated via GUI.");
        }

        $exists = DB::table($table)->where($primaryKey, $rowId)->exists();
        if (! $exists) {
            throw new \InvalidArgumentException("Row {$primaryKey}={$rowId} was not found in '{$table}'.");
        }

        $payload = $this->sanitizeRowPayload($schema['columns'], $values, isInsert: false);
        if (empty($payload)) {
            throw new \InvalidArgumentException('No modifiable column values were provided for update.');
        }

        $affected = DB::transaction(function () use ($table, $primaryKey, $rowId, $payload): int {
            return DB::table($table)->where($primaryKey, $rowId)->update($payload);
        });

        $this->invalidateCachesIfRelevant($table);

        AuditLogService::record(
            category: 'database',
            action: 'database.row_updated',
            summary: "Updated row {$primaryKey}={$rowId} in {$table}",
            subjectLabel: "{$table}#{$rowId}",
            metadata: [
                'table' => $table,
                'primary_key' => $rowId,
                'updated_columns' => array_keys($payload),
                'affected_rows' => $affected,
            ],
        );

        return [
            'table' => $table,
            'id' => $rowId,
            'affected_rows' => $affected,
        ];
    }

    /**
     * Delete a single row by primary key from a writable table.
     *
     * @return array<string, mixed>
     */
    public function deleteRow(string $table, string|int $rowId): array
    {
        $this->assertTableWritable($table);

        $schema = $this->describeTable($table);
        $primaryKey = $schema['primary_key'];
        if ($primaryKey === null) {
            throw new \InvalidArgumentException("Table '{$table}' has no primary key and cannot be deleted via GUI.");
        }

        if ($table === 'users' && auth()->id() !== null && (string) auth()->id() === (string) $rowId) {
            throw new \InvalidArgumentException('You cannot delete your own active administrator account.');
        }

        $affected = DB::transaction(function () use ($table, $primaryKey, $rowId): int {
            return DB::table($table)->where($primaryKey, $rowId)->delete();
        });

        if ($affected === 0) {
            throw new \InvalidArgumentException("Row {$primaryKey}={$rowId} was not found in '{$table}'.");
        }

        $this->invalidateCachesIfRelevant($table);

        AuditLogService::record(
            category: 'database',
            action: 'database.row_deleted',
            summary: "Deleted row {$primaryKey}={$rowId} from {$table}",
            subjectLabel: "{$table}#{$rowId}",
            metadata: [
                'table' => $table,
                'primary_key' => $rowId,
                'affected_rows' => $affected,
            ],
        );

        return [
            'table' => $table,
            'id' => $rowId,
            'affected_rows' => $affected,
        ];
    }

    /**
     * Execute a guarded single-statement SQL command from the SQL Terminal.
     *
     * @return array<string, mixed>
     */
    public function executeSql(string $rawSql, bool $allowMutations = false): array
    {
        $sql = trim($rawSql);
        if ($sql === '') {
            throw new \InvalidArgumentException('Enter a SQL statement to execute.');
        }

        // Strip trailing semicolons and reject stacked multi-statement queries.
        $sql = rtrim($sql, "; \t\n\r\0\x0B");
        if ($this->containsUnquotedSemicolon($sql)) {
            throw new \InvalidArgumentException('Multiple stacked SQL statements are not allowed. Execute one statement at a time.');
        }

        $stripped = $this->stripSqlCommentsAndStrings($sql);
        $upper = strtoupper(trim($stripped));

        // Always reject dangerous DDL / administrative commands.
        foreach (self::BLOCKED_KEYWORDS as $blocked) {
            if (preg_match('/\b'.$blocked.'\b/', $upper)) {
                throw new \InvalidArgumentException("SQL keyword '{$blocked}' is blocked by ITFleet database governance policy.");
            }
        }

        if (! preg_match('/^([A-Z]+)/', $upper, $matches)) {
            throw new \InvalidArgumentException('Unable to parse leading SQL command.');
        }

        $verb = $matches[1];
        $isRead = in_array($verb, ['SELECT', 'EXPLAIN', 'SHOW'], true)
            || ($verb === 'WITH' && ! preg_match('/\b(INSERT|UPDATE|DELETE)\b/', $upper));

        $isWrite = in_array($verb, ['INSERT', 'UPDATE', 'DELETE'], true)
            || ($verb === 'WITH' && preg_match('/\b(INSERT|UPDATE|DELETE)\b/', $upper));

        if (! $isRead && ! $isWrite) {
            throw new \InvalidArgumentException("Unsupported SQL statement '{$verb}'. Allowed commands: SELECT, WITH, EXPLAIN, INSERT, UPDATE, DELETE.");
        }

        if ($isWrite && ! $allowMutations) {
            throw new \InvalidArgumentException('Write Mode is currently OFF. Enable Write Mode to execute INSERT, UPDATE, or DELETE commands.');
        }

        if ($isWrite) {
            $this->validateWriteSqlGuardrails($upper);
        }

        $start = microtime(true);

        if ($isRead) {
            $rawRows = DB::select($sql);
            $durationMs = round((microtime(true) - $start) * 1000, 2);

            $totalReturned = count($rawRows);
            $truncated = $totalReturned > self::MAX_QUERY_ROWS;
            $sliced = $truncated ? array_slice($rawRows, 0, self::MAX_QUERY_ROWS) : $rawRows;

            $rows = array_map(fn (object $r): array => $this->maskRow((array) $r), $sliced);
            $columns = ! empty($rows) ? array_keys($rows[0]) : [];

            return [
                'success' => true,
                'statement_type' => 'read',
                'verb' => $verb,
                'columns' => $columns,
                'rows' => $rows,
                'row_count' => $totalReturned,
                'displayed_count' => count($rows),
                'truncated' => $truncated,
                'duration_ms' => $durationMs,
                'driver' => DB::getDriverName(),
            ];
        }

        $affected = DB::transaction(function () use ($sql): int {
            return DB::affectingStatement($sql);
        });
        $durationMs = round((microtime(true) - $start) * 1000, 2);

        Cache::forget('itfleet:itam:mismatches');

        AuditLogService::record(
            category: 'database',
            action: 'database.sql_executed',
            summary: sprintf('SQL Terminal %s affected %d row(s)', $verb, $affected),
            subjectLabel: 'SQL Terminal',
            metadata: [
                'verb' => $verb,
                'affected_rows' => $affected,
                'sql_preview' => mb_substr($sql, 0, 500),
                'duration_ms' => $durationMs,
            ],
        );

        return [
            'success' => true,
            'statement_type' => 'write',
            'verb' => $verb,
            'affected_rows' => $affected,
            'columns' => [],
            'rows' => [],
            'row_count' => 0,
            'displayed_count' => 0,
            'truncated' => false,
            'duration_ms' => $durationMs,
            'driver' => DB::getDriverName(),
        ];
    }

    /**
     * Starter SQL snippets tailored to ITFleet tables.
     *
     * @return array<int, array{label: string, mode: string, sql: string}>
     */
    public function starterQueries(): array
    {
        return [
            [
                'label' => 'Fleet Devices Summary',
                'mode' => 'read',
                'sql' => 'SELECT device_type, status, COUNT(*) AS total FROM devices GROUP BY device_type, status ORDER BY total DESC',
            ],
            [
                'label' => 'Active Employee Assignments',
                'mode' => 'read',
                'sql' => 'SELECT e.name AS employee, e.department, d.asset_tag, d.brand, d.model, d.cpu_tier, d.ram_gb, a.match_score FROM assignments a JOIN employees e ON e.id = a.employee_id JOIN devices d ON d.id = a.device_id WHERE a.unassigned_at IS NULL ORDER BY e.name ASC LIMIT 50',
            ],
            [
                'label' => 'Available Stockroom Units',
                'mode' => 'read',
                'sql' => "SELECT asset_tag, device_type, brand, model, cpu_tier, ram_gb, storage_gb, storage_type, condition, location FROM devices WHERE status = 'available' ORDER BY ram_gb DESC LIMIT 50",
            ],
            [
                'label' => 'Role Profiles & Baselines',
                'mode' => 'read',
                'sql' => 'SELECT id, name, min_cpu_tier, min_ram_gb, min_storage_gb, requires_gpu, min_gpu_tier, portability_required FROM role_profiles ORDER BY name ASC',
            ],
            [
                'label' => 'Recent Audit Trail',
                'mode' => 'read',
                'sql' => 'SELECT id, category, action, actor_name, summary, created_at FROM audit_logs ORDER BY id DESC LIMIT 30',
            ],
            [
                'label' => 'Update Device Location (Template)',
                'mode' => 'write',
                'sql' => "UPDATE devices SET location = 'Manila HQ' WHERE asset_tag = 'LAP-001'",
            ],
        ];
    }

    private function assertTableExists(string $table): void
    {
        if (! $this->tableExists($table)) {
            throw new \InvalidArgumentException("Database table '{$table}' does not exist.");
        }
    }

    private function assertTableWritable(string $table): void
    {
        $this->assertTableExists($table);

        if ($this->isReadOnlyTable($table)) {
            throw new \InvalidArgumentException("Table '{$table}' is protected and read-only in Database Studio.");
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $rawColumns
     */
    private function resolvePrimaryKey(string $table, array $rawColumns): ?string
    {
        try {
            $indexes = Schema::getIndexes($table);
            foreach ($indexes as $index) {
                if (! empty($index['primary']) && ! empty($index['columns'])) {
                    return (string) $index['columns'][0];
                }
            }
        } catch (Throwable) {
            // Fall through to column name heuristic
        }

        foreach ($rawColumns as $col) {
            if (($col['name'] ?? '') === 'id') {
                return 'id';
            }
        }

        return null;
    }

    private function isSearchableColumnType(string $typeName): bool
    {
        $lower = strtolower($typeName);

        return str_contains($lower, 'char')
            || str_contains($lower, 'text')
            || str_contains($lower, 'string')
            || str_contains($lower, 'clob')
            || str_contains($lower, 'uuid')
            || str_contains($lower, 'json')
            || str_contains($lower, 'enum');
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function maskRow(array $row): array
    {
        foreach (self::MASKED_COLUMNS as $col) {
            if (array_key_exists($col, $row) && $row[$col] !== null && $row[$col] !== '') {
                $row[$col] = '••••••••';
            }
        }

        return $row;
    }

    /**
     * @param  array<int, array<string, mixed>>  $columns
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    private function sanitizeRowPayload(array $columns, array $values, bool $isInsert): array
    {
        $colByName = [];
        foreach ($columns as $col) {
            $colByName[$col['name']] = $col;
        }

        $payload = [];
        foreach ($values as $key => $val) {
            if (! is_string($key) || ! isset($colByName[$key])) {
                continue;
            }

            $meta = $colByName[$key];

            // Do not overwrite primary key on update or auto-increment PK with empty string on insert.
            if ($meta['is_primary'] && (! $isInsert || ($meta['auto_increment'] && ($val === '' || $val === null)))) {
                continue;
            }

            // Never overwrite a masked secret with the mask placeholder.
            if ($meta['is_masked'] && ($val === '••••••••' || $val === '' || $val === null)) {
                continue;
            }

            if ($val === '' && $meta['nullable']) {
                $payload[$key] = null;

                continue;
            }

            $typeLower = strtolower($meta['type_name']);
            if ($val !== null && $val !== '') {
                if (str_contains($typeLower, 'bool')) {
                    $payload[$key] = filter_var($val, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? (bool) $val;

                    continue;
                }
                if (preg_match('/^(int|integer|bigint|smallint|tinyint)/', $typeLower)) {
                    $payload[$key] = (int) $val;

                    continue;
                }
                if (preg_match('/^(float|double|decimal|numeric|real)/', $typeLower)) {
                    $payload[$key] = (float) $val;

                    continue;
                }
            }

            $payload[$key] = $val;
        }

        $now = now()->toDateTimeString();
        if ($isInsert) {
            if (isset($colByName['created_at']) && ! array_key_exists('created_at', $payload)) {
                $payload['created_at'] = $now;
            }
            if (isset($colByName['updated_at']) && ! array_key_exists('updated_at', $payload)) {
                $payload['updated_at'] = $now;
            }
        } elseif (isset($colByName['updated_at']) && ! array_key_exists('updated_at', $payload)) {
            $payload['updated_at'] = $now;
        }

        return $payload;
    }

    private function validateWriteSqlGuardrails(string $upperStripped): void
    {
        // Prevent mutating immutable or protected system tables.
        foreach (self::READ_ONLY_TABLES as $protected) {
            $tableUpper = strtoupper($protected);
            if (preg_match('/\b(INTO|UPDATE|FROM)\s+["`]?'.$tableUpper.'["`]?\b/', $upperStripped)) {
                throw new \InvalidArgumentException("Table '{$protected}' is protected and cannot be modified from the SQL Terminal.");
            }
        }

        // Require explicit WHERE clause for UPDATE and DELETE to prevent accidental full-table wipes.
        if (preg_match('/\b(UPDATE|DELETE)\b/', $upperStripped) && ! preg_match('/\bWHERE\b/', $upperStripped)) {
            throw new \InvalidArgumentException('UPDATE and DELETE statements require an explicit WHERE clause to prevent full-table modification.');
        }
    }

    private function containsUnquotedSemicolon(string $sql): bool
    {
        $inSingle = false;
        $inDouble = false;
        $len = strlen($sql);

        for ($i = 0; $i < $len; $i++) {
            $ch = $sql[$i];
            if ($ch === "'" && ! $inDouble) {
                $inSingle = ! $inSingle;
            } elseif ($ch === '"' && ! $inSingle) {
                $inDouble = ! $inDouble;
            } elseif ($ch === ';' && ! $inSingle && ! $inDouble) {
                return true;
            }
        }

        return false;
    }

    private function stripSqlCommentsAndStrings(string $sql): string
    {
        $noBlockComments = (string) preg_replace('/\/\*.*?\*\//s', ' ', $sql);
        $noLineComments = (string) preg_replace('/--[^\r\n]*/', ' ', $noBlockComments);
        $noSingleStrings = (string) preg_replace("/'(?:''|[^'])*'/", "''", $noLineComments);

        return $noSingleStrings;
    }

    private function invalidateCachesIfRelevant(string $table): void
    {
        if (in_array($table, ['devices', 'employees', 'assignments', 'role_profiles'], true)) {
            Cache::forget('itfleet:itam:mismatches');
        }
    }
}
