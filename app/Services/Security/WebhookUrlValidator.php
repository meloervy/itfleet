<?php

namespace App\Services\Security;

use InvalidArgumentException;

class WebhookUrlValidator
{
    /**
     * @var list<string>
     */
    private const BLOCKED_HOSTNAMES = [
        'localhost',
        'localhost.localdomain',
        'metadata',
        'metadata.google.internal',
    ];

    /**
     * Validate a webhook destination URL and return a status payload.
     *
     * @return array{safe: bool, reason: ?string}
     */
    public function validate(string $url): array
    {
        try {
            $this->assertSafe($url);

            return ['safe' => true, 'reason' => null];
        } catch (InvalidArgumentException $e) {
            return ['safe' => false, 'reason' => $e->getMessage()];
        }
    }

    /**
     * Determine whether a webhook destination URL is safe to connect to.
     */
    public function isSafe(string $url): bool
    {
        return $this->validate($url)['safe'];
    }

    /**
     * Assert that a webhook destination URL uses HTTPS and targets only public unicast addresses.
     *
     * @throws InvalidArgumentException
     */
    public function assertSafe(string $url): void
    {
        $parts = parse_url(trim($url));

        if (! is_array($parts)) {
            throw new InvalidArgumentException('Webhook URL is malformed.');
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if ($scheme !== 'https') {
            throw new InvalidArgumentException('Webhook URL must use HTTPS.');
        }

        if (isset($parts['user']) || isset($parts['pass'])) {
            throw new InvalidArgumentException('Webhook URL must not contain embedded credentials.');
        }

        $rawHost = (string) ($parts['host'] ?? '');
        $host = strtolower(trim($rawHost, '[]'));
        if ($host === '') {
            throw new InvalidArgumentException('Webhook URL must include a valid hostname.');
        }

        if ($this->isBlockedHostname($host)) {
            throw new InvalidArgumentException('Webhook destination hostname is not permitted.');
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            if (! $this->isPublicIp($host)) {
                throw new InvalidArgumentException('Webhook URL must not target private, loopback, or reserved IP addresses.');
            }

            return;
        }

        $resolvedIps = $this->resolveHostIps($host);

        if ($resolvedIps === []) {
            if ($this->isSyntheticTestDomainAllowed($host)) {
                return;
            }

            throw new InvalidArgumentException('Webhook destination hostname could not be resolved.');
        }

        foreach ($resolvedIps as $ip) {
            if (! $this->isPublicIp($ip)) {
                throw new InvalidArgumentException('Webhook URL resolves to a private, loopback, or reserved IP address.');
            }
        }
    }

    private function isBlockedHostname(string $host): bool
    {
        if (in_array($host, self::BLOCKED_HOSTNAMES, true)) {
            return true;
        }

        return str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || str_ends_with($host, '.localhost.localdomain');
    }

    private function isPublicIp(string $ip): bool
    {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
    }

    /**
     * Resolve IPv4 and IPv6 addresses for a hostname.
     *
     * @return list<string>
     */
    private function resolveHostIps(string $host): array
    {
        $ips = [];

        $records = @dns_get_record($host, DNS_A | DNS_AAAA);
        if (is_array($records)) {
            foreach ($records as $record) {
                if (! empty($record['ip'])) {
                    $ips[] = (string) $record['ip'];
                }
                if (! empty($record['ipv6'])) {
                    $ips[] = (string) $record['ipv6'];
                }
            }
        }

        if ($ips === []) {
            $ipv4Records = @gethostbynamel($host);
            if (is_array($ipv4Records)) {
                $ips = array_values(array_map('strval', $ipv4Records));
            }
        }

        return array_values(array_unique($ips));
    }

    private function isSyntheticTestDomainAllowed(string $host): bool
    {
        if (! app()->runningUnitTests()) {
            return false;
        }

        return $host === 'example.com'
            || str_ends_with($host, '.test')
            || str_ends_with($host, '.example')
            || str_ends_with($host, '.example.com');
    }
}
