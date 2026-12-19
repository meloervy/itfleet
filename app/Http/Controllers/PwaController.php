<?php

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;

class PwaController extends Controller
{
    /**
     * Serve the service worker from the site root with a version derived from the current Vite build.
     */
    public function serviceWorker(): Response
    {
        $assets = $this->precacheUrls();
        $version = substr(md5(implode('|', $assets).'|'.$this->sourceMtime()), 0, 12);

        $script = (string) File::get(resource_path('pwa/sw.js'));
        $script = str_replace(
            ['__VERSION__', '__PRECACHE__'],
            [$version, (string) json_encode($assets, JSON_UNESCAPED_SLASHES)],
            $script
        );

        return response($script, 200, [
            'Content-Type' => 'application/javascript; charset=utf-8',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
            'Service-Worker-Allowed' => '/',
        ]);
    }

    /**
     * Static offline fallback shown for uncached navigations.
     */
    public function offline(): Response
    {
        return response()->view('pwa.offline', [], 200, [
            'Cache-Control' => 'no-cache',
        ]);
    }

    /**
     * @return list<string>
     */
    protected function precacheUrls(): array
    {
        $urls = [
            '/offline',
            '/manifest.webmanifest',
            '/images/itfleet-mark.svg',
            '/images/pwa/icon-192.png',
            '/images/pwa/icon-512.png',
            '/images/pwa/apple-touch-icon.png',
        ];

        $manifestPath = public_path('build/manifest.json');
        if (File::exists($manifestPath)) {
            $manifest = json_decode((string) File::get($manifestPath), true);
            foreach (is_array($manifest) ? $manifest : [] as $entry) {
                if (! is_array($entry)) {
                    continue;
                }
                if (! empty($entry['file'])) {
                    $urls[] = '/build/'.$entry['file'];
                }
                foreach ($entry['css'] ?? [] as $css) {
                    $urls[] = '/build/'.$css;
                }
            }
        }

        return array_values(array_unique($urls));
    }

    protected function sourceMtime(): int
    {
        $path = resource_path('pwa/sw.js');

        return File::exists($path) ? (int) File::lastModified($path) : 0;
    }
}
