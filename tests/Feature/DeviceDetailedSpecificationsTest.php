<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\Device;
use App\Models\Employee;
use App\Models\SoftwareLicense;
use App\Models\SoftwareLicenseAssignment;
use App\Models\User;
use App\Services\DemoPresetService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeviceDetailedSpecificationsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create();
    }

    public function test_demo_presets_populate_software_status_and_identification_profiles(): void
    {
        $presetService = app(DemoPresetService::class);

        // Small preset: verify OS diversity, health/connectivity variety, and non-compute behavior
        $presetService->applyPreset(DemoPresetService::PRESET_SMALL);

        $computeDevices = Device::compute()->get();
        $this->assertCount(23, $computeDevices);

        $osNames = $computeDevices->map(fn (Device $d) => $d->software_info['os_name'] ?? null)->filter()->values();
        $this->assertTrue($osNames->contains(fn (string $os) => str_contains($os, 'Windows 11')));
        $this->assertTrue($osNames->contains(fn (string $os) => str_contains($os, 'Windows 10')));
        $this->assertTrue($osNames->contains(fn (string $os) => str_contains($os, 'macOS')));
        $this->assertTrue($osNames->contains(fn (string $os) => str_contains($os, 'Ubuntu')));

        $aiRig = Device::where('asset_tag', 'DSK-003')->firstOrFail();
        $this->assertSame('Gigabyte', $aiRig->identification_info['motherboard_vendor']);
        $this->assertSame('Kingston', $aiRig->identification_info['memory_vendor']);
        $this->assertNotEmpty($aiRig->software_info['installed_apps']);

        $inRepair = Device::where('asset_tag', 'LAP-011')->firstOrFail();
        $this->assertSame('offline', $inRepair->system_status['connectivity']);
        $this->assertSame('critical', $inRepair->system_status['health_status']);
        $this->assertNotEmpty($inRepair->system_status['health_alerts']);

        $agingWin10 = Device::where('asset_tag', 'DSK-008')->firstOrFail();
        $this->assertSame('Windows 10 Pro', $agingWin10->software_info['os_name']);
        $this->assertSame('warning', $agingWin10->system_status['health_status']);

        $retired = Device::where('asset_tag', 'DSK-011')->firstOrFail();
        $this->assertSame('offline', $retired->system_status['connectivity']);
        $this->assertFalse($retired->system_status['antivirus_enabled']);
        $this->assertFalse($retired->system_status['firewall_enabled']);

        $mobile = Device::where('device_type', 'mobile')->firstOrFail();
        $this->assertNotEmpty($mobile->software_info['os_name']);
        $this->assertNotEmpty($mobile->system_status['connectivity']);
        $this->assertNotEmpty($mobile->identification_info['mac_address']);

        $monitor = Device::where('device_type', 'monitor')->firstOrFail();
        $this->assertNull($monitor->software_info);
        $this->assertNull($monitor->system_status);
        $this->assertNotEmpty($monitor->identification_info['manufacturer']);
        $this->assertArrayHasKey('resolution', $monitor->specifications);

        // Medium preset
        $presetService->applyPreset(DemoPresetService::PRESET_MEDIUM);
        $this->assertEquals(85, Device::compute()->whereNotNull('software_info')->whereNotNull('system_status')->whereNotNull('identification_info')->count());

        // Large preset
        $presetService->applyPreset(DemoPresetService::PRESET_LARGE);
        $this->assertEquals(250, Device::compute()->whereNotNull('software_info')->whereNotNull('system_status')->whereNotNull('identification_info')->count());
    }

    public function test_device_show_page_exposes_detailed_profiles_and_custodian_licenses(): void
    {
        $employee = Employee::create([
            'name' => 'Elena Santos',
            'department' => 'Engineering',
        ]);

        $license = SoftwareLicense::create([
            'name' => 'JetBrains All Products Pack',
            'vendor' => 'JetBrains',
            'license_key' => 'JB-ENT-2026-001',
            'category' => 'development',
            'license_type' => 'saas',
            'billing_cycle' => 'annual',
            'total_seats' => 10,
            'cost_per_seat' => 18500.00,
            'purchase_date' => now()->subMonths(3)->toDateString(),
            'renewal_date' => now()->addMonths(9)->toDateString(),
            'status' => 'active',
        ]);

        SoftwareLicenseAssignment::create([
            'software_license_id' => $license->id,
            'employee_id' => $employee->id,
            'assigned_at' => now()->subDays(10),
            'assigned_by_user_id' => $this->admin->id,
        ]);

        $device = Device::create([
            'asset_tag' => 'LAP-DET-01',
            'serial_number' => 'SN-DET-0001',
            'device_type' => 'laptop',
            'brand' => 'Dell',
            'model' => 'XPS 15 9530',
            'cpu' => 'Intel Core i9-13900H',
            'cpu_tier' => 'high',
            'ram_gb' => 32,
            'storage_type' => 'SSD',
            'storage_gb' => 1024,
            'gpu' => 'NVIDIA RTX 4070 Laptop',
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2024,
            'condition' => 'excellent',
            'status' => 'assigned',
            'lifecycle_stage' => 'deployment',
            'software_info' => [
                'os_name' => 'Windows 11 Pro',
                'os_edition' => '24H2',
                'os_version' => '10.0.26100.2454',
                'os_serial' => '00331-20001-12345-AAOEM',
                'installations_count' => 48,
                'dependencies_count' => 9,
                'installed_apps' => [
                    ['name' => 'Visual Studio Code', 'version' => '1.96.2', 'vendor' => 'Microsoft Corp.'],
                ],
            ],
            'system_status' => [
                'connectivity' => 'online',
                'antivirus_enabled' => true,
                'antivirus_name' => 'Windows Defender',
                'firewall_enabled' => true,
                'firewall_name' => 'Windows Defender Firewall',
                'health_status' => 'healthy',
            ],
            'identification_info' => [
                'device_name' => 'MNL-LAP-DET-01',
                'dns_name' => 'mnl-lap-det-01.corp.itfleet.ph',
                'ip_address' => '10.24.12.44',
                'mac_address' => 'B8:CA:3A:11:22:33',
                'motherboard_vendor' => 'Dell',
                'memory_vendor' => 'Kingston',
            ],
        ]);

        Assignment::create([
            'device_id' => $device->id,
            'employee_id' => $employee->id,
            'assigned_at' => now()->subDays(5),
            'match_score' => 0.95,
            'assignment_source' => 'ai_recommended',
        ]);

        $this->actingAs($this->admin)
            ->get(route('devices.show', $device->id))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Devices/Show')
                ->where('device.software_info.os_name', 'Windows 11 Pro')
                ->where('device.system_status.connectivity', 'online')
                ->where('device.identification_info.device_name', 'MNL-LAP-DET-01')
                ->where('device.active_assignment.employee.active_license_assignments.0.license.name', 'JetBrains All Products Pack')
            );
    }

    public function test_store_and_update_persist_profiles_and_preserve_existing_when_omitted(): void
    {
        $storeResponse = $this->actingAs($this->admin)->post('/devices', [
            'asset_tag' => 'DSK-TEL-01',
            'device_type' => 'desktop',
            'brand' => 'Custom',
            'model' => 'Workstation Rig',
            'cpu' => 'AMD Ryzen Threadripper 7970X',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'condition' => 'excellent',
            'status' => 'available',
            'software_info' => [
                'os_name' => 'Windows 11 Pro',
                'os_version' => '10.0.26100.2454',
                'installations_count' => 0,
                'installed_apps' => [
                    ['name' => 'Docker Desktop', 'version' => '4.36.0', 'vendor' => 'Docker Inc.'],
                    ['name' => '   ', 'version' => '1.0'],
                ],
            ],
            'system_status' => [
                'connectivity' => 'offline',
                'antivirus_enabled' => false,
                'firewall_enabled' => true,
                'health_status' => 'warning',
                'health_alerts' => ['Pending reboot', '   '],
                'uptime_hours' => 0,
            ],
            'identification_info' => [
                'device_name' => 'ORT-DSK-TEL-01',
                'hypervisor' => true,
                'virtual_machine' => false,
                'motherboard_vendor' => 'Gigabyte',
                'memory_vendor' => 'Kingston',
            ],
        ]);

        $storeResponse->assertRedirect('/devices');

        $device = Device::where('asset_tag', 'DSK-TEL-01')->firstOrFail();
        $this->assertSame('Windows 11 Pro', $device->software_info['os_name']);
        $this->assertSame(0, $device->software_info['installations_count']);
        $this->assertCount(1, $device->software_info['installed_apps']);
        $this->assertFalse($device->system_status['antivirus_enabled']);
        $this->assertTrue($device->system_status['firewall_enabled']);
        $this->assertSame(0, $device->system_status['uptime_hours']);
        $this->assertSame(['Pending reboot'], $device->system_status['health_alerts']);
        $this->assertTrue($device->identification_info['hypervisor']);
        $this->assertFalse($device->identification_info['virtual_machine']);

        // Update core fields without sending telemetry profile keys -> existing JSON profiles must stay intact
        $updateResponse = $this->actingAs($this->admin)->put(route('devices.update', $device->id), [
            'asset_tag' => 'DSK-TEL-01',
            'device_type' => 'desktop',
            'brand' => 'Custom',
            'model' => 'Workstation Rig',
            'cpu' => 'AMD Ryzen Threadripper 7970X',
            'cpu_tier' => 'workstation',
            'ram_gb' => 64,
            'storage_type' => 'SSD',
            'storage_gb' => 2048,
            'gpu_tier' => 'dedicated-high',
            'year_acquired' => 2025,
            'condition' => 'good',
            'status' => 'available',
            'lifecycle_stage' => 'deployment',
            'notes' => 'Updated condition without touching telemetry.',
        ]);

        $updateResponse->assertRedirect();

        $device->refresh();
        $this->assertSame('good', $device->condition);
        $this->assertSame('Windows 11 Pro', $device->software_info['os_name']);
        $this->assertSame('offline', $device->system_status['connectivity']);
        $this->assertSame('ORT-DSK-TEL-01', $device->identification_info['device_name']);
    }

    public function test_local_os_and_vendor_png_logo_assets_are_valid_png_files(): void
    {
        $pngSignature = "\x89PNG\r\n\x1a\n";

        $expectedFiles = [
            'public/images/logos/os/windows-11.png',
            'public/images/logos/os/windows-10.png',
            'public/images/logos/os/macos.png',
            'public/images/logos/os/ubuntu.png',
            'public/images/logos/os/chromeos.png',
            'public/images/logos/os/ios.png',
            'public/images/logos/os/android.png',
            'public/images/logos/vendors/intel.png',
            'public/images/logos/vendors/amd.png',
            'public/images/logos/vendors/apple.png',
            'public/images/logos/vendors/nvidia.png',
            'public/images/logos/vendors/qualcomm.png',
            'public/images/logos/vendors/dell.png',
            'public/images/logos/vendors/hp.png',
            'public/images/logos/vendors/lenovo.png',
            'public/images/logos/vendors/acer.png',
            'public/images/logos/vendors/asus.png',
            'public/images/logos/vendors/microsoft.png',
            'public/images/logos/vendors/gigabyte.png',
            'public/images/logos/vendors/kingston.png',
            'public/images/logos/vendors/corsair.png',
            'public/images/logos/vendors/samsung.png',
            'public/images/logos/vendors/crucial.png',
            'public/images/logos/vendors/skhynix.png',
            'public/images/logos/vendors/lg.png',
            'public/images/logos/vendors/google.png',
            'public/images/logos/vendors/logitech.png',
            'public/images/logos/vendors/msi.png',
        ];

        foreach ($expectedFiles as $relativePath) {
            $fullPath = base_path($relativePath);
            $this->assertFileExists($fullPath, "Missing PNG logo asset: {$relativePath}");
            $header = file_get_contents($fullPath, false, null, 0, 8);
            $this->assertSame($pngSignature, $header, "Invalid PNG signature for asset: {$relativePath}");
        }
    }
}
