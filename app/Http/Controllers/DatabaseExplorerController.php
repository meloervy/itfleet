<?php

namespace App\Http\Controllers;

use App\Services\DatabaseExplorerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class DatabaseExplorerController extends Controller
{
    public function __construct(
        private readonly DatabaseExplorerService $explorer
    ) {}

    /**
     * Render the Database Studio (MySQL-like table browser + SQL Terminal).
     */
    public function index(Request $request): Response
    {
        $tables = $this->explorer->listTables();
        $requestedTable = (string) $request->query('table', '');

        $defaultTable = 'devices';
        if ($requestedTable !== '' && $this->explorer->tableExists($requestedTable)) {
            $defaultTable = $requestedTable;
        } elseif (! $this->explorer->tableExists($defaultTable) && ! empty($tables)) {
            $defaultTable = $tables[0]['name'];
        }

        $initialData = $this->explorer->tableExists($defaultTable)
            ? $this->explorer->browseTable($defaultTable, $request->query())
            : null;

        return Inertia::render('Admin/DatabaseExplorer', [
            'tables' => $tables,
            'initialTable' => $defaultTable,
            'initialData' => $initialData,
            'starterQueries' => $this->explorer->starterQueries(),
        ]);
    }

    /**
     * Fetch paginated, filtered, sorted rows and schema for a specific table.
     */
    public function showTable(Request $request, string $table): JsonResponse
    {
        try {
            $data = $this->explorer->browseTable($table, [
                'search' => $request->query('search', ''),
                'filter_column' => $request->query('filter_column', ''),
                'filter_operator' => $request->query('filter_operator', 'contains'),
                'filter_value' => $request->query('filter_value', ''),
                'sort_column' => $request->query('sort_column', ''),
                'sort_direction' => $request->query('sort_direction', 'desc'),
                'per_page' => $request->integer('per_page', 25),
                'page' => $request->integer('page', 1),
            ]);

            return response()->json([
                'success' => true,
                'data' => $data,
                'tables' => $this->explorer->listTables(),
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        } catch (Throwable $e) {
            return response()->json(['success' => false, 'message' => 'Failed to read table: '.$e->getMessage()], 422);
        }
    }

    /**
     * Insert a new row into a writable table.
     */
    public function storeRow(Request $request, string $table): JsonResponse
    {
        $validated = $request->validate([
            'values' => ['required', 'array'],
        ]);

        try {
            $result = $this->explorer->insertRow($table, $validated['values']);

            return response()->json([
                'success' => true,
                'message' => "Row inserted into '{$table}'.",
                'result' => $result,
            ], 201);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        } catch (Throwable $e) {
            return response()->json(['success' => false, 'message' => 'Database constraint error: '.$e->getMessage()], 422);
        }
    }

    /**
     * Update an existing row in a writable table.
     */
    public function updateRow(Request $request, string $table, string $rowId): JsonResponse
    {
        $validated = $request->validate([
            'values' => ['required', 'array'],
        ]);

        try {
            $result = $this->explorer->updateRow($table, $rowId, $validated['values']);

            return response()->json([
                'success' => true,
                'message' => "Row #{$rowId} updated in '{$table}'.",
                'result' => $result,
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        } catch (Throwable $e) {
            return response()->json(['success' => false, 'message' => 'Database constraint error: '.$e->getMessage()], 422);
        }
    }

    /**
     * Delete a row from a writable table.
     */
    public function destroyRow(string $table, string $rowId): JsonResponse
    {
        try {
            $result = $this->explorer->deleteRow($table, $rowId);

            return response()->json([
                'success' => true,
                'message' => "Row #{$rowId} deleted from '{$table}'.",
                'result' => $result,
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        } catch (Throwable $e) {
            return response()->json(['success' => false, 'message' => 'Database constraint error: '.$e->getMessage()], 422);
        }
    }

    /**
     * Execute a guarded SQL command from the SQL Terminal.
     */
    public function executeQuery(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'sql' => ['required', 'string', 'max:10000'],
            'allow_mutations' => ['nullable', 'boolean'],
        ]);

        try {
            $result = $this->explorer->executeSql(
                $validated['sql'],
                (bool) ($validated['allow_mutations'] ?? false)
            );

            return response()->json($result);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'SQL Error: '.$e->getMessage(),
            ], 422);
        }
    }

    /**
     * Export filtered rows from a table as CSV.
     */
    public function exportCsv(Request $request, string $table): StreamedResponse|JsonResponse
    {
        try {
            $data = $this->explorer->browseTable($table, [
                'search' => $request->query('search', ''),
                'filter_column' => $request->query('filter_column', ''),
                'filter_operator' => $request->query('filter_operator', 'contains'),
                'filter_value' => $request->query('filter_value', ''),
                'sort_column' => $request->query('sort_column', ''),
                'sort_direction' => $request->query('sort_direction', 'desc'),
                'per_page' => 100,
                'page' => 1,
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }

        $filename = "{$table}_export_".now()->format('Ymd_His').'.csv';
        $columnNames = array_column($data['columns'], 'name');
        $rows = $data['rows'];

        return response()->streamDownload(function () use ($columnNames, $rows): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fputcsv($out, $columnNames);
            foreach ($rows as $row) {
                $line = [];
                foreach ($columnNames as $col) {
                    $val = $row[$col] ?? '';
                    if (is_array($val) || is_object($val)) {
                        $val = json_encode($val);
                    }
                    $line[] = $val;
                }
                fputcsv($out, $line);
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
