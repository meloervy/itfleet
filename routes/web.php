<?php

use App\Enums\UserRole;
use App\Http\Controllers\ApiTokenController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\ConsumableController;
use App\Http\Controllers\ContractController;
use App\Http\Controllers\CustodyController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DatabaseExplorerController;
use App\Http\Controllers\DemoController;
use App\Http\Controllers\DeviceController;
use App\Http\Controllers\EmployeeController;
use App\Http\Controllers\FleetAssistantController;
use App\Http\Controllers\GlobalSearchController;
use App\Http\Controllers\HardwareImageController;
use App\Http\Controllers\MaintenanceController;
use App\Http\Controllers\MatchingController;
use App\Http\Controllers\MismatchController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\OnboardingKitController;
use App\Http\Controllers\ProcurementController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PwaController;
use App\Http\Controllers\RoleProfileController;
use App\Http\Controllers\SelfServiceController;
use App\Http\Controllers\SoftwareLicenseController;
use App\Http\Controllers\StockroomController;
use App\Http\Controllers\UserManagementController;
use App\Http\Controllers\WebhookController;
use App\Models\RoleProfile;
use App\Services\DemoPresetService;
use Illuminate\Support\Facades\Route;

Route::get('/', function (DemoPresetService $demoPresetService) {
    if (auth()->check()) {
        if (auth()->user()?->role === UserRole::Employee) {
            return redirect()->route('self-service.index');
        }

        return redirect()->route('dashboard');
    }

    if (config('itam.demo_mode')) {
        $demoPresetService->ensureDemoUsers();

        if (RoleProfile::count() === 0) {
            $preset = (string) config('itam.default_demo_preset', DemoPresetService::PRESET_SMALL);
            $demoPresetService->applyPreset($preset);
        }
    }

    return redirect()->route('login');
});

// Progressive Web App: service worker (root scope, build-versioned) and offline fallback page
Route::get('/sw.js', [PwaController::class, 'serviceWorker'])->name('pwa.service-worker');
Route::get('/offline', [PwaController::class, 'offline'])->name('pwa.offline');

// Login-Page Demo Sandbox Launcher & Reset (Active only when ITFLEET_DEMO_MODE=true)
Route::post('/demo/launch', [DemoController::class, 'launch'])->middleware('throttle:20,1')->name('demo.launch');
Route::post('/demo/reset', [DemoController::class, 'reset'])->middleware('throttle:6,1')->name('demo.reset');

// Session Keep-Alive & Auth Health Heartbeat
Route::get('/session-keepalive', function () {
    return response()->json([
        'authenticated' => auth()->check(),
        'user' => auth()->user() ? [
            'id' => auth()->id(),
            'name' => auth()->user()->name,
            'role' => auth()->user()->role?->value ?? auth()->user()->role,
        ] : null,
        'csrf_token' => csrf_token(),
    ]);
})->name('session.keepalive');

Route::middleware(['auth', 'active'])->group(function () {
    // ------------------------------------------------------------------------
    // Universal Authenticated Routes (All Active Roles, Including Employee)
    // ------------------------------------------------------------------------

    // Employee Self-Service Portal
    Route::get('/my-assets', [SelfServiceController::class, 'index'])->name('self-service.index');
    Route::post('/my-assets/{device}/attest', [SelfServiceController::class, 'attest'])->whereNumber('device')->name('self-service.attest');
    Route::post('/my-assets/{device}/report-lost', [SelfServiceController::class, 'reportLostStolen'])->whereNumber('device')->name('self-service.report-lost');

    // Personal Account Profile
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::match(['patch', 'post'], '/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    // In-App Governance & Alert Notifications
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markAsRead'])->name('notifications.read');
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllAsRead'])->name('notifications.read-all');

    // Demo Role & Preset Switchers (Active only when ITFLEET_DEMO_MODE=true)
    Route::post('/demo/switch-role', [DemoController::class, 'switchRole'])->middleware('throttle:30,1')->name('demo.switch-role');
    Route::post('/demo/switch-preset', [DemoController::class, 'switchPreset'])->middleware('throttle:10,1')->name('demo.switch-preset');

    // ------------------------------------------------------------------------
    // Staff Read-Only & API Token Routes (Admin, Manager, Technician, Auditor)
    // ------------------------------------------------------------------------
    Route::middleware('role:admin,technician,viewer')->group(function () {
        // Dashboard
        Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

        // Devices (Listing & Detail Read-Only)
        Route::get('/devices', [DeviceController::class, 'index'])->name('devices.index');
        Route::get('/devices/{id}', [DeviceController::class, 'show'])->whereNumber('id')->name('devices.show');

        // Employees (Listing Read-Only)
        Route::get('/employees', [EmployeeController::class, 'index'])->name('employees.index');

        // Central Maintenance Log (Read-Only)
        Route::get('/maintenance', [MaintenanceController::class, 'index'])->name('maintenance.index');

        // Software Licenses & SaaS Directory (Read-Only)
        Route::get('/licenses', [SoftwareLicenseController::class, 'index'])->name('licenses.index');

        // Role Profiles (Read-Only)
        Route::get('/role-profiles', [RoleProfileController::class, 'index'])->name('role-profiles.index');

        // Mismatch Detection & Fleet Audit (Read-Only)
        Route::get('/mismatches', [MismatchController::class, 'index'])->name('mismatches.index');

        // Global Quick Search (Command Palette API)
        Route::get('/search/quick', [GlobalSearchController::class, 'quick'])->name('search.quick');

        // Enterprise Check-In / Check-Out Custody Hub (Read-Only)
        Route::get('/custody', [CustodyController::class, 'index'])->name('custody.index');

        // Procurement & Vendor Directory (Read-Only)
        Route::get('/procurement', [ProcurementController::class, 'index'])->name('procurement.index');

        // Contract Lifecycle Management (Read-Only)
        Route::get('/contracts', [ContractController::class, 'index'])->name('contracts.index');

        // Global Stockrooms & Physical Inventory Hubs (Read-Only)
        Route::get('/stockrooms', [StockroomController::class, 'index'])->name('stockrooms.index');

        // Standalone Consumables & Accessories Inventory (Read-Only)
        Route::get('/consumables', [ConsumableController::class, 'index'])->name('consumables.index');

        // Onboarding Kits Directory (Read-Only)
        Route::get('/onboarding-kits', [OnboardingKitController::class, 'index'])->name('onboarding-kits.index');

        // AI Fleet Assistant ("Talk to your Fleet" - Read-Only Analytics & Conversations)
        Route::get('/fleet-assistant/context', [FleetAssistantController::class, 'context'])->name('fleet-assistant.context');
        Route::post('/fleet-assistant/query', [FleetAssistantController::class, 'query'])->middleware('throttle:ai-actions')->name('fleet-assistant.query');
        Route::get('/fleet-assistant/conversations', [FleetAssistantController::class, 'conversations'])->name('fleet-assistant.conversations.index');
        Route::get('/fleet-assistant/conversations/{conversationId}', [FleetAssistantController::class, 'showConversation'])->name('fleet-assistant.conversations.show');
        Route::delete('/fleet-assistant/conversations/{conversationId}', [FleetAssistantController::class, 'destroyConversation'])->name('fleet-assistant.conversations.destroy');

        // Personal API Token Management (Staff Only)
        Route::post('/profile/api-tokens', [ApiTokenController::class, 'store'])->name('profile.api-tokens.store');
        Route::delete('/profile/api-tokens/{tokenId}', [ApiTokenController::class, 'destroy'])->whereNumber('tokenId')->name('profile.api-tokens.destroy');
    });

    // Enterprise Audit Log Trail & CSV Export (Admin, Manager, Auditor)
    Route::middleware('role:admin,viewer')->group(function () {
        Route::get('/audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');
        Route::get('/audit-logs/export/csv', [AuditLogController::class, 'exportCsv'])->name('audit-logs.export.csv');
    });

    // ------------------------------------------------------------------------
    // IT Asset Management & Administrative Operations (Admin & Manager Only)
    // ------------------------------------------------------------------------
    Route::middleware('role:admin')->group(function () {
        // Devices (Inventory Mutations & Lifecycle Management)
        Route::get('/devices/create', [DeviceController::class, 'create'])->name('devices.create');
        Route::get('/devices/export/pdf', [DeviceController::class, 'exportPdf'])->name('devices.export.pdf');
        Route::get('/devices/export/csv', [DeviceController::class, 'exportCsv'])->name('devices.export.csv');
        Route::get('/devices/export/depreciation-journal', [DeviceController::class, 'exportDepreciationJournal'])->name('devices.export.depreciation-journal');
        Route::post('/devices/import/csv/preview', [DeviceController::class, 'importCsvPreview'])->name('devices.import.csv.preview');
        Route::post('/devices/import/csv', [DeviceController::class, 'importCsv'])->name('devices.import.csv');
        Route::post('/devices', [DeviceController::class, 'store'])->name('devices.store');
        Route::put('/devices/{id}', [DeviceController::class, 'update'])->whereNumber('id')->name('devices.update');
        Route::delete('/devices/{id}', [DeviceController::class, 'destroy'])->whereNumber('id')->name('devices.destroy');
        Route::post('/devices/{id}/lifecycle', [DeviceController::class, 'updateLifecycle'])->whereNumber('id')->name('devices.lifecycle.update');
        Route::post('/devices/{id}/assign', [DeviceController::class, 'assign'])->whereNumber('id')->name('devices.assign');
        Route::post('/devices/{id}/unassign', [DeviceController::class, 'unassign'])->whereNumber('id')->name('devices.unassign');
        Route::post('/devices/{id}/reclaim', [DeviceController::class, 'reclaim'])->whereNumber('id')->name('devices.reclaim');
        Route::post('/devices/{id}/retire', [DeviceController::class, 'retire'])->whereNumber('id')->name('devices.retire');

        // Software Licenses & Seat Allocation
        Route::get('/licenses/export/pdf', [SoftwareLicenseController::class, 'exportPdf'])->name('licenses.export.pdf');
        Route::get('/licenses/export/csv', [SoftwareLicenseController::class, 'exportCsv'])->name('licenses.export.csv');
        Route::post('/licenses', [SoftwareLicenseController::class, 'store'])->name('licenses.store');
        Route::put('/licenses/{id}', [SoftwareLicenseController::class, 'update'])->whereNumber('id')->name('licenses.update');
        Route::delete('/licenses/{id}', [SoftwareLicenseController::class, 'destroy'])->whereNumber('id')->name('licenses.destroy');
        Route::post('/licenses/{id}/assign', [SoftwareLicenseController::class, 'assignSeat'])->whereNumber('id')->name('licenses.assign');
        Route::post('/license-assignments/{id}/revoke', [SoftwareLicenseController::class, 'revokeSeat'])->whereNumber('id')->name('licenses.revoke');

        // Hardware Imagery Lookup (Wikimedia & Canonical Registry)
        Route::post('/hardware/image-lookup', [HardwareImageController::class, 'lookup'])->middleware('throttle:ai-actions')->name('hardware.image-lookup');

        // AI-Powered Device Spec Identification (Gemini)
        Route::post('/devices/identify-specs', [DeviceController::class, 'identifySpecs'])->middleware('throttle:ai-actions')->name('devices.identify-specs');

        // Role Profiles (Configuration Mutations)
        Route::post('/role-profiles', [RoleProfileController::class, 'store'])->name('role-profiles.store');
        Route::put('/role-profiles/{id}', [RoleProfileController::class, 'update'])->whereNumber('id')->name('role-profiles.update');
        Route::delete('/role-profiles/{id}', [RoleProfileController::class, 'destroy'])->whereNumber('id')->name('role-profiles.destroy');

        // Onboarding Kits (CRUD & Atomic Provisioning)
        Route::post('/onboarding-kits', [OnboardingKitController::class, 'store'])->name('onboarding-kits.store');
        Route::put('/onboarding-kits/{onboardingKit}', [OnboardingKitController::class, 'update'])->whereNumber('onboardingKit')->name('onboarding-kits.update');
        Route::delete('/onboarding-kits/{onboardingKit}', [OnboardingKitController::class, 'destroy'])->whereNumber('onboardingKit')->name('onboarding-kits.destroy');
        Route::post('/onboarding-kits/{onboardingKit}/provision', [OnboardingKitController::class, 'provision'])->whereNumber('onboardingKit')->name('onboarding-kits.provision');

        // Employees (Directory Mutations & Allocation Actions)
        Route::get('/employees/export/pdf', [EmployeeController::class, 'exportPdf'])->name('employees.export.pdf');
        Route::get('/employees/export/csv', [EmployeeController::class, 'exportCsv'])->name('employees.export.csv');
        Route::post('/employees/import/csv', [EmployeeController::class, 'importCsv'])->name('employees.import.csv');
        Route::post('/employees', [EmployeeController::class, 'store'])->name('employees.store');
        Route::match(['put', 'post'], '/employees/{id}', [EmployeeController::class, 'update'])->whereNumber('id')->name('employees.update');
        Route::post('/employees/{id}/unassign', [EmployeeController::class, 'unassign'])->whereNumber('id')->name('employees.unassign');
        Route::post('/employees/{id}/offboard', [EmployeeController::class, 'offboard'])->whereNumber('id')->name('employees.offboard');

        // Match & Recommendation Engine
        Route::get('/match', [MatchingController::class, 'index'])->name('match.index');
        Route::post('/match/extract', [MatchingController::class, 'extract'])->middleware('throttle:ai-actions')->name('match.extract');
        Route::post('/match/derive-workload', [MatchingController::class, 'deriveWorkload'])->name('match.derive-workload');
        Route::post('/match/rank', [MatchingController::class, 'rank'])->name('match.rank');
        Route::post('/match/assign', [MatchingController::class, 'assign'])->name('match.assign');
        Route::post('/match/simulate', [MatchingController::class, 'simulate'])->name('match.simulate');
        Route::post('/match/bridge-swap', [MatchingController::class, 'executeBridgeSwap'])->name('match.bridge-swap');
        Route::post('/match/peer-swap', [MatchingController::class, 'executePeerSwap'])->name('match.peer-swap');
        Route::post('/match/rebalance-chain', [MatchingController::class, 'executeRebalanceChain'])->name('match.rebalance-chain');
        Route::post('/match/test-gemini', [MatchingController::class, 'testGemini'])->middleware('throttle:ai-actions')->name('match.test-gemini');

        // Custody Check-In / Check-Out Workflows
        Route::post('/custody/checkout', [CustodyController::class, 'checkout'])->name('custody.checkout');
        Route::post('/custody/{assignment}/checkin', [CustodyController::class, 'checkin'])->whereNumber('assignment')->name('custody.checkin');
        Route::get('/custody/{assignment}/receipt', [CustodyController::class, 'receiptPdf'])->whereNumber('assignment')->name('custody.receipt');

        // Stockrooms & Inter-Stockroom Transfers
        Route::post('/stockrooms', [StockroomController::class, 'store'])->name('stockrooms.store');
        Route::put('/stockrooms/{stockroom}', [StockroomController::class, 'update'])->whereNumber('stockroom')->name('stockrooms.update');
        Route::delete('/stockrooms/{stockroom}', [StockroomController::class, 'destroy'])->whereNumber('stockroom')->name('stockrooms.destroy');
        Route::post('/stockrooms/transfer', [StockroomController::class, 'transfer'])->name('stockrooms.transfer');
        Route::post('/stockrooms/transfers/{transfer}/complete', [StockroomController::class, 'completeTransfer'])->whereNumber('transfer')->name('stockrooms.transfers.complete');

        // Consumables & Accessories CRUD
        Route::post('/consumables', [ConsumableController::class, 'store'])->name('consumables.store');
        Route::put('/consumables/{consumable}', [ConsumableController::class, 'update'])->whereNumber('consumable')->name('consumables.update');
        Route::delete('/consumables/{consumable}', [ConsumableController::class, 'destroy'])->whereNumber('consumable')->name('consumables.destroy');

        // Vendors & Purchase Orders (Procurement & Receiving)
        Route::post('/vendors', [ProcurementController::class, 'storeVendor'])->name('vendors.store');
        Route::put('/vendors/{vendor}', [ProcurementController::class, 'updateVendor'])->whereNumber('vendor')->name('vendors.update');
        Route::delete('/vendors/{vendor}', [ProcurementController::class, 'destroyVendor'])->whereNumber('vendor')->name('vendors.destroy');
        Route::post('/purchase-orders', [ProcurementController::class, 'storeOrder'])->name('purchase-orders.store');
        Route::post('/purchase-orders/{purchaseOrder}/status', [ProcurementController::class, 'updateOrderStatus'])->whereNumber('purchaseOrder')->name('purchase-orders.status');
        Route::post('/purchase-orders/{purchaseOrder}/receive', [ProcurementController::class, 'receiveOrder'])->whereNumber('purchaseOrder')->name('purchase-orders.receive');

        // Contract Lifecycle CRUD
        Route::post('/contracts', [ContractController::class, 'store'])->name('contracts.store');
        Route::put('/contracts/{contract}', [ContractController::class, 'update'])->whereNumber('contract')->name('contracts.update');
        Route::delete('/contracts/{contract}', [ContractController::class, 'destroy'])->whereNumber('contract')->name('contracts.destroy');
    });

    // ------------------------------------------------------------------------
    // RBAC User & Access Governance (IT Administrator Only)
    // ------------------------------------------------------------------------
    Route::middleware('role:admin')->group(function () {
        Route::get('/admin/users', [UserManagementController::class, 'index'])->name('users.index');
        Route::post('/admin/users', [UserManagementController::class, 'store'])->name('users.store');
        Route::put('/admin/users/{user}', [UserManagementController::class, 'update'])->whereNumber('user')->name('users.update');
        Route::post('/admin/users/{user}/toggle-active', [UserManagementController::class, 'toggleActive'])->whereNumber('user')->name('users.toggle-active');
        Route::delete('/admin/users/{user}', [UserManagementController::class, 'destroy'])->whereNumber('user')->name('users.destroy');
        Route::post('/employees/{id}/anonymize', [EmployeeController::class, 'anonymize'])->whereNumber('id')->name('employees.anonymize');

        // Outbound Signed Webhooks Management
        Route::get('/admin/webhooks', [WebhookController::class, 'index'])->name('webhooks.index');
        Route::post('/admin/webhooks', [WebhookController::class, 'store'])->name('webhooks.store');
        Route::put('/admin/webhooks/{webhook}', [WebhookController::class, 'update'])->whereNumber('webhook')->name('webhooks.update');
        Route::delete('/admin/webhooks/{webhook}', [WebhookController::class, 'destroy'])->whereNumber('webhook')->name('webhooks.destroy');
        Route::post('/admin/webhooks/{webhook}/test', [WebhookController::class, 'test'])->whereNumber('webhook')->name('webhooks.test');

        // Database Studio (Structured Table Explorer, CRUD & Guarded SQL Terminal)
        Route::get('/admin/database', [DatabaseExplorerController::class, 'index'])->name('database.index');
        Route::get('/admin/database/tables/{table}', [DatabaseExplorerController::class, 'showTable'])->where('table', '[A-Za-z0-9_]+')->name('database.table');
        Route::post('/admin/database/tables/{table}/rows', [DatabaseExplorerController::class, 'storeRow'])->where('table', '[A-Za-z0-9_]+')->name('database.rows.store');
        Route::put('/admin/database/tables/{table}/rows/{rowId}', [DatabaseExplorerController::class, 'updateRow'])->where('table', '[A-Za-z0-9_]+')->name('database.rows.update');
        Route::delete('/admin/database/tables/{table}/rows/{rowId}', [DatabaseExplorerController::class, 'destroyRow'])->where('table', '[A-Za-z0-9_]+')->name('database.rows.destroy');
        Route::get('/admin/database/tables/{table}/export', [DatabaseExplorerController::class, 'exportCsv'])->where('table', '[A-Za-z0-9_]+')->name('database.export');
        Route::post('/admin/database/query', [DatabaseExplorerController::class, 'executeQuery'])->name('database.query');
    });

    // ------------------------------------------------------------------------
    // Hardware Maintenance & Servicing Operations (Admin, Manager, Technician)
    // ------------------------------------------------------------------------
    Route::middleware('role:admin,technician')->group(function () {
        Route::post('/devices/{id}/maintenance', [MaintenanceController::class, 'store'])->whereNumber('id')->name('devices.maintenance.store');
        Route::put('/maintenance/{id}', [MaintenanceController::class, 'update'])->whereNumber('id')->name('maintenance.update');
        Route::post('/stockrooms/scan-audit', [StockroomController::class, 'scanAudit'])->name('stockrooms.scan-audit');
        Route::post('/stockrooms/{stockroom}/audits', [StockroomController::class, 'startAudit'])->whereNumber('stockroom')->name('stockrooms.audits.start');
        Route::post('/stockrooms/audits/{audit}/scan', [StockroomController::class, 'scanAuditItem'])->whereNumber('audit')->name('stockrooms.audits.scan');
        Route::post('/stockrooms/audits/{audit}/complete', [StockroomController::class, 'completeAudit'])->whereNumber('audit')->name('stockrooms.audits.complete');
        Route::post('/consumables/{consumable}/adjust', [ConsumableController::class, 'adjust'])->whereNumber('consumable')->name('consumables.adjust');
    });
});

require __DIR__.'/auth.php';
