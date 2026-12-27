<?php

namespace App\Http\Middleware;

use App\Models\Assignment;
use App\Models\Consumable;
use App\Models\Device;
use App\Models\Employee;
use App\Models\MaintenanceLog;
use App\Models\PurchaseOrder;
use App\Models\SoftwareLicense;
use App\Models\Stockroom;
use App\Services\DemoPresetService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    public function __construct(
        private readonly DemoPresetService $demoPresetService,
    ) {}

    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role?->value ?? $user->role,
                    'role_title' => $user->role_title,
                    'avatar' => $user->avatar,
                    'avatar_url' => $user->avatar_url,
                    'department' => $user->department,
                    'region' => $user->region,
                    'job_title' => $user->job_title,
                    'phone' => $user->phone,
                    'is_active' => (bool) $user->is_active,
                    'email_verified_at' => $user->email_verified_at?->toIso8601String(),
                    'created_at' => $user->created_at?->toIso8601String(),
                ] : null,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'reclaimed_details' => fn () => $request->session()->get('reclaimed_details'),
            ],
            'demo' => fn () => [
                'enabled' => (bool) config('itam.demo_mode'),
                'active_preset' => config('itam.demo_mode')
                    ? $this->demoPresetService->getActivePreset()
                    : null,
                'presets' => config('itam.demo_mode')
                    ? array_values(DemoPresetService::presets())
                    : [],
            ],
            'notifications' => function () use ($request): ?array {
                $user = $request->user();
                if (! $user) {
                    return null;
                }

                $items = $user->notifications()
                    ->latest()
                    ->limit(8)
                    ->get()
                    ->map(fn ($notification): array => [
                        'id' => $notification->id,
                        'type' => data_get($notification->data, 'type', 'system'),
                        'severity' => data_get($notification->data, 'severity', 'info'),
                        'title' => data_get($notification->data, 'title', 'Alert'),
                        'message' => data_get($notification->data, 'message', ''),
                        'action_url' => data_get($notification->data, 'action_url'),
                        'read_at' => $notification->read_at?->toIso8601String(),
                        'created_at' => $notification->created_at?->toIso8601String(),
                    ])
                    ->values()
                    ->all();

                return [
                    'unread_count' => (int) $user->unreadNotifications()->count(),
                    'items' => $items,
                ];
            },
            'nav_counts' => function () use ($request): ?array {
                if (! $request->user() || $request->user()->isEmployee()) {
                    return null;
                }

                return Cache::remember('itfleet:nav_counts', 60, function (): array {
                    $warningCutoff = now()
                        ->addDays((int) config('itam.warranty_warning_days', 60))
                        ->toDateString();

                    return [
                        'active_devices' => Device::where('status', '!=', 'retired')->count(),
                        'open_maintenance' => MaintenanceLog::whereIn('status', ['scheduled', 'in_progress'])->count(),
                        'license_alerts' => SoftwareLicense::where('status', '!=', 'cancelled')
                            ->whereNotNull('renewal_date')
                            ->whereDate('renewal_date', '<=', $warningCutoff)
                            ->count(),
                        'employees' => Employee::count(),
                        'overdue_custody' => Assignment::whereNull('unassigned_at')
                            ->whereNotNull('expected_return_at')
                            ->whereDate('expected_return_at', '<', now()->toDateString())
                            ->count(),
                        'open_purchase_orders' => PurchaseOrder::whereIn('status', ['draft', 'submitted', 'approved', 'ordered', 'partially_received'])->count(),
                        'low_stock_rooms' => Stockroom::where('is_active', true)
                            ->whereRaw(
                                '(SELECT COUNT(*) FROM devices WHERE devices.stockroom_id = stockrooms.id AND devices.status = ? AND devices.condition NOT IN (?, ?)) < stockrooms.min_stock_threshold',
                                ['available', 'needs_repair', 'retired']
                            )
                            ->count(),
                        'low_stock_consumables' => Consumable::whereColumn('qty_on_hand', '<=', 'min_threshold')->count(),
                    ];
                });
            },
        ];
    }
}
