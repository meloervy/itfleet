<?php

namespace Tests\Feature;

use Tests\TestCase;

class PwaTest extends TestCase
{
    public function test_service_worker_is_served_from_root_with_versioned_precache(): void
    {
        $response = $this->get('/sw.js');

        $response->assertOk();
        $this->assertStringContainsString('application/javascript', $response->headers->get('Content-Type'));
        $this->assertEquals('/', $response->headers->get('Service-Worker-Allowed'));

        $body = $response->getContent();
        $this->assertStringNotContainsString('__VERSION__', $body);
        $this->assertStringNotContainsString('__PRECACHE__', $body);
        $this->assertStringContainsString('"/offline"', $body);
        $this->assertStringContainsString('"/manifest.webmanifest"', $body);
        $this->assertMatchesRegularExpression('/const VERSION = \'[a-f0-9]{12}\';/', $body);
    }

    public function test_service_worker_precaches_built_vite_assets(): void
    {
        $manifestPath = public_path('build/manifest.json');
        $this->assertFileExists($manifestPath);

        $manifest = json_decode((string) file_get_contents($manifestPath), true);
        $entryFile = collect($manifest)->first(fn ($e) => ! empty($e['isEntry']))['file'] ?? null;
        $this->assertNotNull($entryFile);

        $this->get('/sw.js')->assertSee('/build/'.$entryFile, false);
    }

    public function test_offline_fallback_page_and_manifest_are_available(): void
    {
        $this->get('/offline')->assertOk()->assertSee("You're offline", false);

        $manifest = json_decode((string) file_get_contents(public_path('manifest.webmanifest')), true);
        $this->assertEquals('standalone', $manifest['display']);
        $this->assertEquals('/', $manifest['scope']);

        foreach ($manifest['icons'] as $icon) {
            $this->assertFileExists(public_path(ltrim($icon['src'], '/')));
        }
    }

    public function test_app_shell_links_manifest(): void
    {
        $this->get('/login')
            ->assertOk()
            ->assertSee('rel="manifest" href="/manifest.webmanifest"', false)
            ->assertSee('apple-touch-icon', false);
    }
}
