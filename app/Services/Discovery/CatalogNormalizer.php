<?php

namespace App\Services\Discovery;

class CatalogNormalizer
{
    private const BRAND_ALIASES = [
        'dell' => 'Dell',
        'dell inc' => 'Dell',
        'dell inc.' => 'Dell',
        'dell technologies' => 'Dell',
        'hp' => 'HP',
        'hp inc' => 'HP',
        'hp inc.' => 'HP',
        'hewlett-packard' => 'HP',
        'hewlett packard' => 'HP',
        'lenovo' => 'Lenovo',
        'lenovo corp' => 'Lenovo',
        'lenovo group' => 'Lenovo',
        'apple' => 'Apple',
        'apple inc' => 'Apple',
        'apple inc.' => 'Apple',
        'apple computer' => 'Apple',
        'microsoft' => 'Microsoft',
        'microsoft corporation' => 'Microsoft',
        'asus' => 'ASUS',
        'asustek' => 'ASUS',
        'asustek computer inc.' => 'ASUS',
        'acer' => 'Acer',
        'acer inc.' => 'Acer',
        'cisco' => 'Cisco',
        'cisco systems' => 'Cisco',
        'samsung' => 'Samsung',
        'samsung electronics' => 'Samsung',
    ];

    private const SOFTWARE_ALIASES = [
        'ms office proplus 2021' => 'Microsoft Office 2021',
        'microsoft office 21' => 'Microsoft Office 2021',
        'microsoft office professional plus 2021' => 'Microsoft Office 2021',
        'ms 365' => 'Microsoft 365',
        'microsoft 365 apps for enterprise' => 'Microsoft 365',
        'o365' => 'Microsoft 365',
        'adobe cc' => 'Adobe Creative Cloud',
        'creative cloud' => 'Adobe Creative Cloud',
        'google chrome enterprise' => 'Google Chrome',
        'jetbrains intellij idea ultimate' => 'IntelliJ IDEA Ultimate',
    ];

    /**
     * Normalize raw hardware vendor/manufacturer strings into canonical names.
     */
    public function normalizeBrand(?string $raw): string
    {
        $trimmed = trim((string) ($raw ?? ''));
        if ($trimmed === '') {
            return 'Unknown';
        }

        $key = strtolower(preg_replace('/\s+/', ' ', $trimmed) ?? $trimmed);

        return self::BRAND_ALIASES[$key] ?? $trimmed;
    }

    /**
     * Normalize raw software title strings against canonical catalog names.
     */
    public function normalizeSoftwareName(string $raw): string
    {
        $trimmed = trim($raw);
        $key = strtolower(preg_replace('/\s+/', ' ', $trimmed) ?? $trimmed);

        return self::SOFTWARE_ALIASES[$key] ?? $trimmed;
    }
}
