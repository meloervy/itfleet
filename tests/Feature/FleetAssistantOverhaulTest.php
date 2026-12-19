<?php

namespace Tests\Feature;

use App\Ai\Agents\FleetAnalyticsAgent;
use App\Ai\Tools\AuditActivityTool;
use App\Ai\Tools\ProcurementAndContractsTool;
use App\Ai\Tools\StockroomsAndTransfersTool;
use App\Models\AuditLog;
use App\Models\Device;
use App\Models\User;
use App\Services\Ai\A2uiSurfaceBuilder;
use App\Services\Ai\GeminiHealthGuard;
use App\Services\DemoPresetService;
use App\Services\FleetAssistant\FleetIndexService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\Tools\Request as ToolRequest;
use Tests\TestCase;

class FleetAssistantOverhaulTest extends TestCase
{
    use RefreshDatabase;

    private function enableLiveInteractionsInTest(): void
    {
        Cache::flush();
        config()->set('services.gemini.demo_offline', false);
        config()->set('ai.providers.gemini.key', 'test-interactions-key');
        config()->set('services.gemini.api_key', 'test-interactions-key');
        config()->set('ai.providers.gemini.thinking_level', 'low');
        config()->set('ai.providers.gemini.models.text.default', 'gemini-4-hydrogen');
    }

    /**
     * @param  array<string, mixed>  $a2uiPayload
     * @return array<string, mixed>
     */
    private function interactionResponse(string $id, array $a2uiPayload, array $usage = []): array
    {
        return [
            'id' => $id,
            'status' => 'completed',
            'usage' => $usage,
            'steps' => [
                [
                    'type' => 'model_output',
                    'content' => [['type' => 'text', 'text' => (string) json_encode($a2uiPayload)]],
                ],
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function sampleA2uiPayload(string $summary = 'We have 3 stockrooms.'): array
    {
        return [
            'category' => 'stockrooms',
            'summary' => $summary,
            'root' => 'root_col',
            'components' => [
                ['id' => 'root_col', 'component' => 'Column', 'children' => ['kpis', 'tbl', 'recs', 'ghost']],
                ['id' => 'kpis', 'component' => 'StatGrid', 'stats' => [['label' => 'Hubs', 'value' => '3']]],
                ['id' => 'tbl', 'component' => 'DataTable', 'columns' => ['Code', 'Name'], 'rows' => [['STK-HQ-01', 'HQ Central Depot']]],
                ['id' => 'recs', 'component' => 'RecordList', 'records' => [
                    ['entityType' => 'stockroom', 'id' => 1, 'tag' => 'STK-HQ-01', 'title' => 'HQ Central Depot', 'href' => 'javascript:alert(1)'],
                    ['entityType' => 'stockroom', 'id' => 2, 'tag' => 'STK-REG-01', 'title' => 'Regional Branch Hub', 'href' => '/stockrooms'],
                ]],
                ['id' => 'evil', 'component' => 'ScriptTag', 'text' => '<script>alert(1)</script>'],
            ],
            'suggested_followups' => ['Which stockrooms are low on stock?'],
        ];
    }

    public function test_indexed_a2ui_turn_sends_json_index_with_response_schema_and_persists_a2ui(): void
    {
        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);
        $admin = User::where('email', 'admin@itfleet.local')->firstOrFail();
        $this->enableLiveInteractionsInTest();

        Http::fake([
            'https://generativelanguage.googleapis.com/v1/interactions' => Http::response(
                $this->interactionResponse('int_a2ui_1', $this->sampleA2uiPayload(), ['total_tokens' => 476, 'total_input_tokens' => 410, 'total_output_tokens' => 52, 'total_thought_tokens' => 14])
            ),
        ]);

        $response = $this->actingAs($admin)->postJson(route('fleet-assistant.query'), [
            'prompt' => 'Which stockrooms do we have?',
        ]);

        $response->assertOk()->assertJson([
            'success' => true,
            'source' => 'gemini-4-hydrogen',
            'model_label' => 'Gemini 4 Hydrogen',
            'thinking_level' => 'low',
            'failover_used' => false,
            'category' => 'stockrooms',
            'ai_status' => ['state' => 'online', 'thinking_level' => 'low'],
        ]);

        $data = $response->json();
        $this->assertEquals('1.0', $data['a2ui']['version']);
        $this->assertEquals('itfleet.itam.v1', $data['a2ui']['createSurface']['catalogId']);
        $this->assertEquals('root_col', $data['a2ui']['createSurface']['root']);
        $this->assertEquals(476, $data['usage']['total_tokens']);
        $this->assertEquals('fleet_json_index', $data['tool_trace'][0]['tool']);
        $this->assertNotEmpty($data['conversation_id']);

        // Unknown components and dangling children are stripped; unsafe hrefs removed
        $components = collect($data['a2ui']['createSurface']['components']);
        $this->assertNull($components->firstWhere('id', 'evil'));
        $this->assertNotContains('ghost', $components->firstWhere('id', 'root_col')['children']);
        $records = $components->firstWhere('id', 'recs')['records'];
        $this->assertArrayNotHasKey('href', $records[0]);
        $this->assertEquals('/stockrooms', $records[1]['href']);
        $this->assertCount(2, $data['data_cards']);

        $recorded = Http::recorded();
        $this->assertCount(1, $recorded);
        /** @var HttpRequest $req */
        $req = $recorded[0][0];
        $this->assertEquals(['test-interactions-key'], $req->header('x-goog-api-key'));
        $this->assertEquals('gemini-4-hydrogen', $req['model']);
        $this->assertEquals('low', $req['generation_config']['thinking_level']);
        $this->assertArrayNotHasKey('temperature', $req['generation_config']);
        $this->assertEquals('application/json', $req['response_format']['mime_type']);
        $this->assertEquals('text', $req['response_format']['type']);
        $this->assertStringContainsString('FLEET_JSON_INDEX', (string) $req['input']);
        $this->assertStringContainsString('STK-HQ-01', (string) $req['input']);
        $this->assertArrayNotHasKey('tools', $req->data());

        $show = $this->actingAs($admin)->getJson(
            route('fleet-assistant.conversations.show', ['conversationId' => $data['conversation_id']])
        );
        $show->assertOk();
        $this->assertEquals('1.0', $show->json('messages.1.a2ui.version'));
        $this->assertEquals('low', $show->json('messages.1.thinking_level'));
    }

    public function test_indexed_turn_chains_previous_interaction_id_and_recovers_on_expired_id(): void
    {
        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);
        $admin = User::where('email', 'admin@itfleet.local')->firstOrFail();
        $this->enableLiveInteractionsInTest();

        $call = 0;
        Http::fake([
            'https://generativelanguage.googleapis.com/v1/interactions' => function (HttpRequest $request) use (&$call) {
                $call++;
                if ($call === 1) {
                    return Http::response($this->interactionResponse('int_msg_1', $this->sampleA2uiPayload('Turn 1 answer.')));
                }
                if ($call === 2 && ($request['previous_interaction_id'] ?? null) === 'int_msg_1') {
                    return Http::response(['error' => ['message' => 'Interaction expired']], 404);
                }

                return Http::response($this->interactionResponse('int_msg_2', $this->sampleA2uiPayload('Recovered turn 2 answer.')));
            },
        ]);

        $turn1 = $this->actingAs($admin)->postJson(route('fleet-assistant.query'), ['prompt' => 'First question']);
        $turn1->assertOk();
        $convId = $turn1->json('conversation_id');

        $turn2 = $this->actingAs($admin)->postJson(route('fleet-assistant.query'), [
            'prompt' => 'Follow-up question',
            'conversation_id' => $convId,
        ]);
        $turn2->assertOk()->assertJson(['success' => true, 'source' => 'gemini-4-hydrogen']);
        $this->assertStringContainsString('Recovered turn 2 answer.', $turn2->json('answer'));

        $recorded = Http::recorded();
        $this->assertCount(3, $recorded);
        $this->assertEquals('int_msg_1', $recorded[1][0]['previous_interaction_id']);
        $this->assertArrayNotHasKey('previous_interaction_id', $recorded[2][0]->data());
        $this->assertStringContainsString('Turn 1 answer.', (string) $recorded[2][0]['input']);
        $this->assertFalse((new GeminiHealthGuard)->isCircuitOpen());
    }

    public function test_primary_model_503_fails_over_to_fallback_gemini_model_without_opening_circuit(): void
    {
        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);
        $admin = User::where('email', 'admin@itfleet.local')->firstOrFail();
        $this->enableLiveInteractionsInTest();
        config()->set('ai.providers.gemini.fallback_model', 'gemini-3.5-flash-lite');

        Http::fake(function (HttpRequest $request) {
            if (($request['model'] ?? '') === 'gemini-4-hydrogen') {
                return Http::response(['error' => ['code' => 'service_unavailable', 'message' => 'high demand']], 503);
            }

            return Http::response($this->interactionResponse('int_fallback', $this->sampleA2uiPayload('Answered by failover model.')));
        });

        $response = $this->actingAs($admin)->postJson(route('fleet-assistant.query'), [
            'prompt' => 'Check stockroom readiness',
        ]);

        $response->assertOk()->assertJson([
            'success' => true,
            'source' => 'gemini-3.5-flash-lite',
            'model_label' => 'Gemini 3.5 Flash Lite',
            'failover_used' => true,
        ]);
        $this->assertStringContainsString('Answered by failover model.', $response->json('answer'));
        $this->assertFalse((new GeminiHealthGuard)->isCircuitOpen());
    }

    public function test_fleet_index_file_is_built_cached_refreshed_and_redacted_for_technicians(): void
    {
        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);
        $tech = User::where('email', 'tech@itfleet.local')->firstOrFail();
        $service = app(FleetIndexService::class);

        @unlink($service->indexPath());
        $first = $service->getMasterIndex();
        $this->assertFileExists($service->indexPath());
        $this->assertEquals('itfleet.index.v1', $first['schema_version']);
        $this->assertNotEmpty($first['devices']);
        $this->assertArrayHasKey('financials', $first['summary']);

        // Unchanged DB returns identical disk-cached index
        $second = $service->getMasterIndex();
        $this->assertEquals($first['generated_at'], $second['generated_at']);

        // DB mutation changes the fingerprint and triggers a rebuild
        Device::create([
            'asset_tag' => 'IDX-NEW-1', 'device_type' => 'laptop', 'brand' => 'Dell', 'model' => 'Index Test',
            'cpu' => 'i5', 'cpu_tier' => 'mid', 'ram_gb' => 16, 'storage_gb' => 512, 'storage_type' => 'SSD',
            'gpu_tier' => 'integrated', 'year_acquired' => 2025, 'condition' => 'good', 'status' => 'available',
        ]);
        $third = $service->getMasterIndex();
        $this->assertNotEquals($first['fingerprint'], $third['fingerprint']);
        $this->assertContains('IDX-NEW-1', array_column($third['devices'], 'asset_tag'));

        $redacted = $service->getIndexForUser($tech);
        $this->assertArrayNotHasKey('financials', $redacted['summary']);
        $this->assertArrayNotHasKey('financials', $redacted['devices'][0]);
        $this->assertArrayNotHasKey('annual_value_php', $redacted['contracts'][0]);
        $this->assertArrayNotHasKey('total_amount_php', $redacted['purchase_orders'][0]);
        $this->assertEmpty($redacted['recent_audit_logs']);
        $this->assertArrayHasKey('rbac_notice', $redacted);

        $this->artisan('itfleet:build-ai-index')->assertExitCode(0);
    }

    public function test_a2ui_builder_wraps_offline_markdown_tables_into_native_surfaces(): void
    {
        $builder = new A2uiSurfaceBuilder;
        $envelope = $builder->fromFallbackResponse([
            'answer' => "### Title\n\nIntro line.\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\nTrailing note.",
            'category' => 'stockrooms',
            'data_cards' => [['type' => 'stockroom', 'id' => 1, 'asset_tag' => 'STK-1', 'name' => 'Hub', 'action_url' => '/stockrooms']],
        ]);

        $types = array_column($envelope['createSurface']['components'], 'component');
        $this->assertContains('DataTable', $types);
        $this->assertContains('RecordList', $types);
        $this->assertEquals('1.0', $envelope['version']);

        $restricted = $builder->fromFallbackResponse(['answer' => 'Restricted.', 'category' => 'access_restricted']);
        $this->assertContains('Callout', array_column($restricted['createSurface']['components'], 'component'));
    }

    public function test_expanded_read_only_tools_and_technician_rbac_boundaries(): void
    {
        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);

        $admin = User::where('email', 'admin@itfleet.local')->firstOrFail();
        $tech = User::where('email', 'tech@itfleet.local')->firstOrFail();

        AuditLog::create([
            'user_id' => $admin->id,
            'actor_name' => $admin->name,
            'actor_role' => 'admin',
            'category' => 'asset',
            'action' => 'asset.verified',
            'subject_type' => 'Device',
            'subject_id' => 1,
            'subject_label' => 'LAP-001',
            'summary' => 'Verified asset readiness for audit check',
            'created_at' => now(),
        ]);

        $stockrooms = json_decode((string) (new StockroomsAndTransfersTool)->handle(new ToolRequest([])), true);
        $this->assertEquals(3, $stockrooms['totals']['total_stockrooms']);
        $this->assertNotEmpty($stockrooms['cards']);
        $this->assertEquals('stockroom', $stockrooms['cards'][0]['type']);

        $adminProc = json_decode((string) (new ProcurementAndContractsTool(canViewFinancials: true))->handle(new ToolRequest(['focus' => 'all'])), true);
        $this->assertGreaterThan(0, $adminProc['totals']['total_purchase_orders']);
        $this->assertGreaterThan(0, $adminProc['totals']['total_contracts']);
        $this->assertArrayHasKey('total_amount_php', $adminProc['purchase_orders'][0]);
        $this->assertArrayHasKey('annual_value_php', $adminProc['contracts'][0]);

        $techProc = json_decode((string) (new ProcurementAndContractsTool(canViewFinancials: false))->handle(new ToolRequest(['focus' => 'all'])), true);
        $this->assertTrue($techProc['financials_hidden']);
        $this->assertArrayNotHasKey('total_amount_php', $techProc['purchase_orders'][0]);
        $this->assertArrayNotHasKey('annual_value_php', $techProc['contracts'][0]);

        $audit = json_decode((string) (new AuditActivityTool)->handle(new ToolRequest([])), true);
        $this->assertGreaterThan(0, $audit['total_matched']);
        $this->assertNotEmpty($audit['events']);

        $adminToolNames = array_map(
            static fn ($tool): string => $tool->name(),
            [...FleetAnalyticsAgent::make(user: $admin)->tools()]
        );
        $techToolNames = array_map(
            static fn ($tool): string => $tool->name(),
            [...FleetAnalyticsAgent::make(user: $tech)->tools()]
        );

        $this->assertContains('inspect_stockrooms_and_transfers', $adminToolNames);
        $this->assertContains('inspect_procurement_and_contracts', $adminToolNames);
        $this->assertContains('inspect_audit_activity', $adminToolNames);

        $this->assertContains('inspect_stockrooms_and_transfers', $techToolNames);
        $this->assertContains('inspect_procurement_and_contracts', $techToolNames);
        $this->assertNotContains('inspect_audit_activity', $techToolNames);
    }

    public function test_context_and_offline_fallbacks_cover_stockrooms_procurement_and_contracts(): void
    {
        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);
        $admin = User::where('email', 'admin@itfleet.local')->firstOrFail();

        $ctx = $this->actingAs($admin)->getJson(route('fleet-assistant.context'));
        $ctx->assertOk()
            ->assertJsonStructure([
                'metrics' => [
                    'stockrooms_count',
                    'open_pos_count',
                    'active_contracts_count',
                    'active_licenses_count',
                ],
                'ai_status' => ['thinking_level'],
            ]);

        $stockRes = $this->actingAs($admin)->postJson(route('fleet-assistant.query'), [
            'prompt' => 'Which stockrooms have low stock or active transfers?',
        ]);
        $stockRes->assertOk()->assertJson([
            'success' => true,
            'category' => 'stockrooms',
        ]);
        $this->assertEquals('stockroom', $stockRes->json('data_cards.0.type'));

        $poRes = $this->actingAs($admin)->postJson(route('fleet-assistant.query'), [
            'prompt' => 'Show open purchase orders and vendor status',
        ]);
        $poRes->assertOk()->assertJson([
            'success' => true,
            'category' => 'procurement_contracts',
        ]);
        $this->assertEquals('procurement', $poRes->json('data_cards.0.type'));

        $contractRes = $this->actingAs($admin)->postJson(route('fleet-assistant.query'), [
            'prompt' => 'Which enterprise contracts are active or expiring soon?',
        ]);
        $contractRes->assertOk()->assertJson([
            'success' => true,
            'category' => 'procurement_contracts',
        ]);
        $this->assertEquals('contract', $contractRes->json('data_cards.0.type'));
    }
}
