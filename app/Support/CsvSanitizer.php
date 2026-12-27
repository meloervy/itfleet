<?php

namespace App\Support;

class CsvSanitizer
{
    /**
     * Neutralize spreadsheet formula prefixes in exported CSV cells.
     */
    public static function cell(?string $value): string
    {
        $text = (string) ($value ?? '');
        if ($text !== '' && preg_match('/^[=+\-@\t\r]/', $text)) {
            return "'".$text;
        }

        return $text;
    }
}
