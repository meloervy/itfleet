<?php

namespace App\Services\Ai;

class A2uiSurfaceBuilder
{
    public const CATALOG_ID = 'itfleet.itam.v1';

    /**
     * @var list<string>
     */
    public const CATALOG_TYPES = [
        'Column',
        'Row',
        'Card',
        'Text',
        'Badge',
        'Callout',
        'StatGrid',
        'DataTable',
        'KeyValueList',
        'BarList',
        'RecordList',
        'ActionRow',
        'Divider',
    ];

    /**
     * @var list<string>
     */
    public const VALID_CATEGORIES = [
        'inventory_availability',
        'employee_custody',
        'stockrooms',
        'software_licenses',
        'maintenance_health',
        'fleet_mismatches',
        'procurement_contracts',
        'financials',
        'governance_audit',
        'general_itam',
    ];

    /**
     * Flat JSON Schema compatible with Gemini Interactions API `response_format` for A2UI v1.0 output.
     *
     * @return array<string, mixed>
     */
    public function geminiResponseSchema(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'category' => [
                    'type' => 'string',
                    'enum' => self::VALID_CATEGORIES,
                ],
                'summary' => [
                    'type' => 'string',
                    'description' => 'Concise 1-2 sentence plain-text or Markdown executive summary of the answer.',
                ],
                'root' => [
                    'type' => 'string',
                    'description' => 'ID of the root Column or Card component.',
                ],
                'components' => [
                    'type' => 'array',
                    'description' => 'Flat A2UI v1.0 adjacency list of UI components referenced by ID.',
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'id' => ['type' => 'string'],
                            'component' => ['type' => 'string', 'enum' => self::CATALOG_TYPES],
                            'children' => ['type' => 'array', 'items' => ['type' => 'string']],
                            'title' => ['type' => 'string'],
                            'text' => ['type' => 'string'],
                            'variant' => ['type' => 'string'],
                            'tone' => ['type' => 'string', 'enum' => ['neutral', 'info', 'success', 'warning', 'danger']],
                            'columns' => ['type' => 'array', 'items' => ['type' => 'string']],
                            'rows' => ['type' => 'array', 'items' => ['type' => 'array', 'items' => ['type' => 'string']]],
                            'stats' => [
                                'type' => 'array',
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'label' => ['type' => 'string'],
                                        'value' => ['type' => 'string'],
                                        'subtext' => ['type' => 'string'],
                                        'tone' => ['type' => 'string'],
                                    ],
                                    'required' => ['label', 'value'],
                                ],
                            ],
                            'entries' => [
                                'type' => 'array',
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'label' => ['type' => 'string'],
                                        'value' => ['type' => 'string'],
                                    ],
                                    'required' => ['label', 'value'],
                                ],
                            ],
                            'bars' => [
                                'type' => 'array',
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'label' => ['type' => 'string'],
                                        'value' => ['type' => 'number'],
                                        'max' => ['type' => 'number'],
                                        'display' => ['type' => 'string'],
                                        'tone' => ['type' => 'string'],
                                    ],
                                    'required' => ['label', 'value', 'max', 'display'],
                                ],
                            ],
                            'records' => [
                                'type' => 'array',
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'entityType' => ['type' => 'string'],
                                        'id' => ['type' => 'integer'],
                                        'tag' => ['type' => 'string'],
                                        'title' => ['type' => 'string'],
                                        'subtitle' => ['type' => 'string'],
                                        'location' => ['type' => 'string'],
                                        'meta' => ['type' => 'string'],
                                        'status' => ['type' => 'string'],
                                        'href' => ['type' => 'string'],
                                    ],
                                    'required' => ['entityType', 'title'],
                                ],
                            ],
                            'actions' => [
                                'type' => 'array',
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'label' => ['type' => 'string'],
                                        'href' => ['type' => 'string'],
                                        'prompt' => ['type' => 'string'],
                                        'variant' => ['type' => 'string'],
                                    ],
                                    'required' => ['label'],
                                ],
                            ],
                        ],
                        'required' => ['id', 'component'],
                    ],
                ],
                'suggested_followups' => [
                    'type' => 'array',
                    'items' => ['type' => 'string'],
                ],
            ],
            'required' => ['category', 'summary', 'root', 'components', 'suggested_followups'],
        ];
    }

    /**
     * Validate and wrap a structured Gemini A2UI JSON payload into a compliant A2UI v1.0 wire envelope.
     *
     * @param  array<string, mixed>  $decoded
     * @return array<string, mixed>
     */
    public function buildEnvelopeFromStructuredResponse(array $decoded, string $surfaceId): array
    {
        $rawComponents = is_array($decoded['components'] ?? null) ? $decoded['components'] : [];

        $byId = [];
        $order = [];

        foreach ($rawComponents as $comp) {
            if (! is_array($comp)) {
                continue;
            }

            $id = trim((string) ($comp['id'] ?? ''));
            $type = trim((string) ($comp['component'] ?? ''));

            if ($id === '' || ! in_array($type, self::CATALOG_TYPES, true) || isset($byId[$id])) {
                continue;
            }

            $sanitized = $this->sanitizeComponent($comp, $id, $type);
            $byId[$id] = $sanitized;
            $order[] = $id;
        }

        // Remove dangling child references so adjacency list is strictly closed
        foreach ($order as $id) {
            if (isset($byId[$id]['children']) && is_array($byId[$id]['children'])) {
                $byId[$id]['children'] = array_values(array_filter(
                    $byId[$id]['children'],
                    static fn (mixed $childId): bool => is_string($childId) && isset($byId[$childId]) && $childId !== $id
                ));
            }
        }

        $rootId = trim((string) ($decoded['root'] ?? ''));
        if ($rootId === '' || ! isset($byId[$rootId])) {
            $summaryText = trim((string) ($decoded['summary'] ?? ''));
            if (empty($order)) {
                $byId['summary_text'] = [
                    'id' => 'summary_text',
                    'component' => 'Text',
                    'variant' => 'body',
                    'text' => $summaryText !== '' ? $summaryText : 'No matching records found.',
                ];
                $order[] = 'summary_text';
            }

            $rootId = 'root_surface';
            $byId[$rootId] = [
                'id' => $rootId,
                'component' => 'Column',
                'children' => array_values($order),
            ];
            array_unshift($order, $rootId);
        }

        $finalComponents = array_map(
            static fn (string $id): array => $byId[$id],
            $order
        );

        return [
            'version' => '1.0',
            'createSurface' => [
                'surfaceId' => $surfaceId,
                'catalogId' => self::CATALOG_ID,
                'root' => $rootId,
                'components' => $finalComponents,
            ],
            'updateDataModel' => [
                'surfaceId' => $surfaceId,
                'data' => [],
            ],
        ];
    }

    /**
     * Extract normalized legacy-compatible record cards from an A2UI envelope's RecordList nodes.
     *
     * @param  array<string, mixed>  $envelope
     * @return list<array<string, mixed>>
     */
    public function extractDataCards(array $envelope): array
    {
        $components = $envelope['createSurface']['components'] ?? [];
        $cards = [];
        $seen = [];

        foreach ($components as $comp) {
            if (! is_array($comp) || ($comp['component'] ?? '') !== 'RecordList') {
                continue;
            }

            foreach ($comp['records'] ?? [] as $rec) {
                if (! is_array($rec) || count($cards) >= 6) {
                    continue;
                }

                $entityType = strtolower((string) ($rec['entityType'] ?? 'device'));
                $tag = (string) ($rec['tag'] ?? '');
                $title = (string) ($rec['title'] ?? '');
                $key = $entityType.':'.($rec['id'] ?? $tag ?: $title);

                if ($title === '' || isset($seen[$key])) {
                    continue;
                }
                $seen[$key] = true;

                $cards[] = [
                    'type' => $entityType,
                    'id' => isset($rec['id']) ? (int) $rec['id'] : null,
                    'asset_tag' => $tag,
                    'name' => $title,
                    'specs' => (string) ($rec['subtitle'] ?? ''),
                    'location' => (string) ($rec['location'] ?? ''),
                    'status' => strtolower((string) ($rec['status'] ?? '')),
                    'action_url' => $this->sanitizeHref($rec['href'] ?? null),
                    'meta' => (string) ($rec['meta'] ?? ''),
                ];
            }
        }

        return $cards;
    }

    /**
     * Build a concise Markdown string summarizing the A2UI response (for clipboard copy & transcripts).
     *
     * @param  array<string, mixed>  $decoded
     * @param  array<string, mixed>  $envelope
     */
    public function buildMarkdownSummary(array $decoded, array $envelope): string
    {
        $summary = trim((string) ($decoded['summary'] ?? ''));
        $lines = $summary !== '' ? [$summary] : [];

        foreach ($envelope['createSurface']['components'] ?? [] as $comp) {
            if (! is_array($comp)) {
                continue;
            }

            $type = $comp['component'] ?? '';
            if ($type === 'Text' && ! empty($comp['text'])) {
                $text = trim((string) $comp['text']);
                if ($text !== '' && $text !== $summary) {
                    $lines[] = $text;
                }
            } elseif ($type === 'StatGrid' && ! empty($comp['stats'])) {
                $statParts = array_map(
                    static fn (array $s): string => "**{$s['label']}**: {$s['value']}",
                    array_filter($comp['stats'], 'is_array')
                );
                if (! empty($statParts)) {
                    $lines[] = implode(' · ', $statParts);
                }
            }
        }

        return trim(implode("\n\n", array_slice($lines, 0, 5))) ?: 'Fleet Assistant response ready.';
    }

    /**
     * Convert an offline Local DB Engine or faked agent response into a compliant A2UI v1.0 envelope.
     *
     * @param  array<string, mixed>  $fallbackResult
     * @return array<string, mixed>
     */
    public function fromFallbackResponse(array $fallbackResult, ?string $surfaceId = null): array
    {
        $surfaceId ??= 'surface_'.bin2hex(random_bytes(4));
        $answer = trim((string) ($fallbackResult['answer'] ?? ''));
        $category = (string) ($fallbackResult['category'] ?? 'general_itam');
        $dataCards = is_array($fallbackResult['data_cards'] ?? null) ? $fallbackResult['data_cards'] : [];

        $components = [];
        $rootChildren = [];

        if ($category === 'access_restricted') {
            $components[] = [
                'id' => 'rbac_callout',
                'component' => 'Callout',
                'tone' => 'warning',
                'title' => 'Restricted Financial Analytics',
                'text' => $answer,
            ];
            $rootChildren[] = 'rbac_callout';
        } else {
            [$narrative, $tableBlock] = $this->splitLeadingNarrativeAndFirstTable($answer);

            if ($narrative !== '') {
                $components[] = [
                    'id' => 'narrative_text',
                    'component' => 'Text',
                    'variant' => 'body',
                    'text' => $narrative,
                ];
                $rootChildren[] = 'narrative_text';
            }

            if ($tableBlock !== null) {
                $components[] = [
                    'id' => 'primary_table',
                    'component' => 'DataTable',
                    'columns' => $tableBlock['headers'],
                    'rows' => $tableBlock['rows'],
                ];
                $rootChildren[] = 'primary_table';
            }

            if (! empty($tableBlock['trailing'] ?? '')) {
                $components[] = [
                    'id' => 'trailing_text',
                    'component' => 'Text',
                    'variant' => 'body',
                    'text' => $tableBlock['trailing'],
                ];
                $rootChildren[] = 'trailing_text';
            }
        }

        if (! empty($dataCards)) {
            $records = array_map(fn (array $card): array => array_filter([
                'entityType' => (string) ($card['type'] ?? 'device'),
                'id' => isset($card['id']) ? (int) $card['id'] : null,
                'tag' => (string) ($card['asset_tag'] ?? ''),
                'title' => (string) ($card['name'] ?? 'Record'),
                'subtitle' => (string) ($card['specs'] ?? ''),
                'location' => (string) ($card['location'] ?? ''),
                'meta' => (string) ($card['meta'] ?? ''),
                'status' => (string) ($card['status'] ?? ''),
                'href' => $this->sanitizeHref($card['action_url'] ?? null),
            ], static fn (mixed $v): bool => $v !== null && $v !== ''), array_slice($dataCards, 0, 6));

            $components[] = [
                'id' => 'records_list',
                'component' => 'RecordList',
                'title' => 'Referenced Records',
                'records' => $records,
            ];
            $rootChildren[] = 'records_list';
        }

        array_unshift($components, [
            'id' => 'root_col',
            'component' => 'Column',
            'children' => $rootChildren,
        ]);

        return [
            'version' => '1.0',
            'createSurface' => [
                'surfaceId' => $surfaceId,
                'catalogId' => self::CATALOG_ID,
                'root' => 'root_col',
                'components' => $components,
            ],
            'updateDataModel' => [
                'surfaceId' => $surfaceId,
                'data' => [],
            ],
        ];
    }

    /**
     * Sanitize an individual component node against the ITFleet A2UI catalog.
     *
     * @param  array<string, mixed>  $comp
     * @return array<string, mixed>
     */
    protected function sanitizeComponent(array $comp, string $id, string $type): array
    {
        $clean = [
            'id' => $id,
            'component' => $type,
        ];

        foreach (['title', 'text', 'variant', 'tone'] as $strField) {
            if (isset($comp[$strField]) && is_string($comp[$strField])) {
                $clean[$strField] = $comp[$strField];
            }
        }

        if (isset($comp['children']) && is_array($comp['children'])) {
            $clean['children'] = array_values(array_filter($comp['children'], 'is_string'));
        }

        if ($type === 'DataTable') {
            $clean['columns'] = is_array($comp['columns'] ?? null)
                ? array_values(array_map('strval', $comp['columns']))
                : [];
            $rows = [];
            foreach ($comp['rows'] ?? [] as $row) {
                if (is_array($row)) {
                    $rows[] = array_values(array_map(static fn (mixed $cell): string => is_scalar($cell) ? (string) $cell : '', $row));
                }
            }
            $clean['rows'] = $rows;
        }

        if ($type === 'StatGrid' && is_array($comp['stats'] ?? null)) {
            $clean['stats'] = array_values(array_map(static fn (array $s): array => array_filter([
                'label' => (string) ($s['label'] ?? ''),
                'value' => (string) ($s['value'] ?? ''),
                'subtext' => isset($s['subtext']) ? (string) $s['subtext'] : null,
                'tone' => isset($s['tone']) ? (string) $s['tone'] : null,
            ], static fn (mixed $v): bool => $v !== null && $v !== ''), array_filter($comp['stats'], 'is_array')));
        }

        if ($type === 'KeyValueList' && is_array($comp['entries'] ?? null)) {
            $clean['entries'] = array_values(array_map(static fn (array $e): array => [
                'label' => (string) ($e['label'] ?? ''),
                'value' => (string) ($e['value'] ?? ''),
            ], array_filter($comp['entries'], 'is_array')));
        }

        if ($type === 'BarList' && is_array($comp['bars'] ?? null)) {
            $clean['bars'] = array_values(array_map(static fn (array $b): array => array_filter([
                'label' => (string) ($b['label'] ?? ''),
                'value' => (float) ($b['value'] ?? 0),
                'max' => max(1.0, (float) ($b['max'] ?? 100)),
                'display' => (string) ($b['display'] ?? ''),
                'tone' => isset($b['tone']) ? (string) $b['tone'] : null,
            ], static fn (mixed $v): bool => $v !== null && $v !== ''), array_filter($comp['bars'], 'is_array')));
        }

        if ($type === 'RecordList' && is_array($comp['records'] ?? null)) {
            $clean['records'] = array_values(array_map(function (array $r): array {
                $href = $this->sanitizeHref($r['href'] ?? null);

                return array_filter([
                    'entityType' => (string) ($r['entityType'] ?? 'device'),
                    'id' => isset($r['id']) ? (int) $r['id'] : null,
                    'tag' => isset($r['tag']) ? (string) $r['tag'] : null,
                    'title' => (string) ($r['title'] ?? ''),
                    'subtitle' => isset($r['subtitle']) ? (string) $r['subtitle'] : null,
                    'location' => isset($r['location']) ? (string) $r['location'] : null,
                    'meta' => isset($r['meta']) ? (string) $r['meta'] : null,
                    'status' => isset($r['status']) ? (string) $r['status'] : null,
                    'href' => $href,
                ], static fn (mixed $v): bool => $v !== null && $v !== '');
            }, array_filter($comp['records'], 'is_array')));
        }

        if ($type === 'ActionRow' && is_array($comp['actions'] ?? null)) {
            $clean['actions'] = array_values(array_map(function (array $a): array {
                $href = $this->sanitizeHref($a['href'] ?? null);

                return array_filter([
                    'label' => (string) ($a['label'] ?? ''),
                    'href' => $href,
                    'prompt' => isset($a['prompt']) ? (string) $a['prompt'] : null,
                    'variant' => isset($a['variant']) ? (string) $a['variant'] : 'secondary',
                ], static fn (mixed $v): bool => $v !== null && $v !== '');
            }, array_filter($comp['actions'], 'is_array')));
        }

        return $clean;
    }

    /**
     * Ensure links only point to safe internal ITFleet routes or HTTPS external URLs.
     */
    protected function sanitizeHref(mixed $raw): ?string
    {
        if (! is_string($raw)) {
            return null;
        }

        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }

        if (str_starts_with($trimmed, '/') && ! str_starts_with($trimmed, '//')) {
            return $trimmed;
        }

        if (preg_match('/^https?:\/\//i', $trimmed)) {
            return $trimmed;
        }

        return null;
    }

    /**
     * Extract the first Markdown table from a fallback answer so offline responses also render native A2UI tables.
     *
     * @return array{0: string, 1: ?array{headers: list<string>, rows: list<list<string>>, trailing: string}}
     */
    protected function splitLeadingNarrativeAndFirstTable(string $markdown): array
    {
        $lines = explode("\n", $markdown);
        $before = [];
        $tableLines = [];
        $after = [];
        $inTable = false;
        $tableDone = false;

        foreach ($lines as $line) {
            $trimmed = trim($line);
            $isTableRow = str_starts_with($trimmed, '|') && str_ends_with($trimmed, '|');

            if (! $tableDone && $isTableRow) {
                $inTable = true;
                $tableLines[] = $trimmed;

                continue;
            }

            if ($inTable) {
                $tableDone = true;
                $inTable = false;
            }

            if (! $tableDone) {
                $before[] = $line;
            } else {
                $after[] = $line;
            }
        }

        if (count($tableLines) < 2) {
            return [$markdown, null];
        }

        $headers = array_values(array_map('trim', array_slice(explode('|', $tableLines[0]), 1, -1)));
        $startIdx = str_contains($tableLines[1], '---') ? 2 : 1;
        $rows = [];

        for ($r = $startIdx; $r < count($tableLines); $r++) {
            $cells = array_values(array_map('trim', array_slice(explode('|', $tableLines[$r]), 1, -1)));
            if (! empty($cells)) {
                $rows[] = $cells;
            }
        }

        if (empty($headers) || empty($rows)) {
            return [$markdown, null];
        }

        return [
            trim(implode("\n", $before)),
            [
                'headers' => $headers,
                'rows' => $rows,
                'trailing' => trim(implode("\n", $after)),
            ],
        ];
    }
}
