<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AuditLogController extends Controller
{
    public function index(Request $request): Response
    {
        $query = $this->filteredQuery($request);

        $logs = $query->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(25)
            ->withQueryString();

        $categoryCounts = AuditLog::query()
            ->selectRaw('category, COUNT(*) as total')
            ->groupBy('category')
            ->pluck('total', 'category');

        $stats = [
            'total_events' => AuditLog::count(),
            'last_24h' => AuditLog::where('created_at', '>=', now()->subDay())->count(),
            'last_7d' => AuditLog::where('created_at', '>=', now()->subDays(7))->count(),
            'unique_actors' => AuditLog::whereNotNull('actor_name')->distinct('actor_name')->count('actor_name'),
        ];

        return Inertia::render('AuditLogs/Index', [
            'logs' => $logs,
            'stats' => $stats,
            'category_counts' => $categoryCounts,
            'categories' => AuditLog::CATEGORIES,
            'filters' => [
                'search' => (string) $request->input('search', ''),
                'category' => (string) $request->input('category', ''),
                'actor_role' => (string) $request->input('actor_role', ''),
                'date_from' => (string) $request->input('date_from', ''),
                'date_to' => (string) $request->input('date_to', ''),
            ],
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $logs = $this->filteredQuery($request)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(2000)
            ->get();

        $filename = 'itfleet-audit-log-'.now()->format('Y-m-d-His').'.csv';

        return response()->streamDownload(function () use ($logs): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            fputcsv($handle, [
                'Timestamp',
                'Actor',
                'Role',
                'Category',
                'Action',
                'Subject Type',
                'Subject',
                'Summary',
                'IP Address',
            ]);

            foreach ($logs as $log) {
                fputcsv($handle, [
                    $log->created_at?->toIso8601String() ?? '',
                    $this->sanitizeCsvCell($log->actor_name ?? 'System'),
                    $this->sanitizeCsvCell($log->actor_role ?? ''),
                    $this->sanitizeCsvCell($log->category),
                    $this->sanitizeCsvCell($log->action),
                    $this->sanitizeCsvCell($log->subject_type ?? ''),
                    $this->sanitizeCsvCell($log->subject_label ?? ''),
                    $this->sanitizeCsvCell($log->summary),
                    $this->sanitizeCsvCell($log->ip_address ?? ''),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    private function filteredQuery(Request $request)
    {
        $query = AuditLog::query();

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search): void {
                $q->where('summary', 'like', "%{$search}%")
                    ->orWhere('subject_label', 'like', "%{$search}%")
                    ->orWhere('actor_name', 'like', "%{$search}%")
                    ->orWhere('action', 'like', "%{$search}%");
            });
        }

        if ($request->filled('category')) {
            $query->where('category', (string) $request->input('category'));
        }

        if ($request->filled('actor_role')) {
            $query->where('actor_role', (string) $request->input('actor_role'));
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', (string) $request->input('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', (string) $request->input('date_to'));
        }

        return $query;
    }

    /**
     * Neutralize spreadsheet formula prefixes in exported CSV cells.
     */
    private function sanitizeCsvCell(?string $value): string
    {
        $text = (string) ($value ?? '');
        if ($text !== '' && preg_match('/^[=+\-@\t\r]/', $text)) {
            return "'".$text;
        }

        return $text;
    }
}
