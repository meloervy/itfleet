<?php

namespace App\Providers;

use App\Events\LowStockDetected;
use App\Listeners\NotifyLowStockListener;
use App\Models\Assignment;
use App\Models\Consumable;
use App\Models\Contract;
use App\Models\Device;
use App\Models\Employee;
use App\Models\MaintenanceLog;
use App\Models\PurchaseOrder;
use App\Models\RoleProfile;
use App\Models\SoftwareLicense;
use App\Models\SoftwareLicenseAssignment;
use App\Models\Stockroom;
use App\Observers\AuditableModelObserver;
use App\Services\ItamTrackingService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Model::preventLazyLoading(! app()->isProduction());

        Vite::prefetch(concurrency: 3);

        RateLimiter::for('api', function (Request $request): Limit {
            return Limit::perMinute(120)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('auth-sensitive', function (Request $request): Limit {
            return Limit::perMinute(10)->by(
                Str::transliterate(Str::lower((string) $request->input('email')).'|'.$request->ip())
            );
        });

        RateLimiter::for('ai-actions', function (Request $request): Limit {
            return Limit::perMinute(30)->by((string) ($request->user()?->id ?? $request->ip()));
        });

        Device::observe(AuditableModelObserver::class);
        SoftwareLicense::observe(AuditableModelObserver::class);
        Employee::observe(AuditableModelObserver::class);
        MaintenanceLog::observe(AuditableModelObserver::class);
        RoleProfile::observe(AuditableModelObserver::class);
        Stockroom::observe(AuditableModelObserver::class);
        Contract::observe(AuditableModelObserver::class);

        Event::listen(LowStockDetected::class, NotifyLowStockListener::class);

        $flush = static function (): void {
            ItamTrackingService::flushCache();
        };

        Assignment::saved($flush);
        Assignment::deleted($flush);
        Consumable::saved($flush);
        Consumable::deleted($flush);
        PurchaseOrder::saved($flush);
        PurchaseOrder::deleted($flush);
        SoftwareLicenseAssignment::saved($flush);
        SoftwareLicenseAssignment::deleted($flush);
    }
}
