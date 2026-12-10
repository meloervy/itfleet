<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\ItamAlertNotification;
use App\Services\DemoPresetService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class NotificationsAndWasmerReadinessTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_inertia_requests_share_notifications(): void
    {
        $admin = User::factory()->admin()->create();

        Notification::send($admin, new ItamAlertNotification(
            alertType: 'contract.expiring',
            severity: 'warning',
            title: 'Contract Renewal Notice',
            message: 'Contract CTR-2026-0002 entered opt-out window.',
            actionUrl: '/contracts',
        ));

        $this->actingAs($admin)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('notifications.unread_count', 1)
                ->has('notifications.items', 1)
                ->where('notifications.items.0.title', 'Contract Renewal Notice')
                ->where('notifications.items.0.severity', 'warning')
                ->where('notifications.items.0.action_url', '/contracts')
            );
    }

    public function test_user_can_mark_single_notification_as_read(): void
    {
        $admin = User::factory()->admin()->create();

        Notification::send($admin, new ItamAlertNotification(
            alertType: 'stockroom.low_stock',
            severity: 'warning',
            title: 'Low Stock Alert',
            message: 'Remote Logistics Vault below threshold.',
            actionUrl: '/stockrooms',
        ));

        $notification = $admin->notifications()->firstOrFail();

        $this->actingAs($admin)
            ->post(route('notifications.read', $notification->id))
            ->assertRedirect();

        $this->assertNotNull($notification->fresh()->read_at);

        $this->actingAs($admin)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('notifications.unread_count', 0)
            );
    }

    public function test_user_cannot_mark_another_users_notification_as_read(): void
    {
        $owner = User::factory()->admin()->create();
        $otherUser = User::factory()->manager()->create();

        Notification::send($owner, new ItamAlertNotification(
            alertType: 'custody.overdue_loaners',
            severity: 'danger',
            title: 'Overdue Loaner',
            message: 'Loaner overdue for return.',
            actionUrl: '/custody',
        ));

        $notification = $owner->notifications()->firstOrFail();

        $this->actingAs($otherUser)
            ->post(route('notifications.read', $notification->id))
            ->assertNotFound();

        $this->assertNull($notification->fresh()->read_at);
    }

    public function test_mark_all_as_read_scopes_strictly_to_authenticated_user(): void
    {
        $admin = User::factory()->admin()->create();
        $manager = User::factory()->manager()->create();

        Notification::send([$admin, $manager], new ItamAlertNotification(
            alertType: 'contract.expiring',
            severity: 'warning',
            title: 'Contract Alert',
            message: 'Expiring soon.',
            actionUrl: '/contracts',
        ));

        Notification::send($admin, new ItamAlertNotification(
            alertType: 'custody.overdue_loaners',
            severity: 'danger',
            title: 'Overdue Loaner Alert',
            message: 'Follow up required.',
            actionUrl: '/custody',
        ));

        $this->assertSame(2, $admin->unreadNotifications()->count());
        $this->assertSame(1, $manager->unreadNotifications()->count());

        $this->actingAs($admin)
            ->post(route('notifications.read-all'))
            ->assertRedirect();

        $this->assertSame(0, $admin->fresh()->unreadNotifications()->count());
        $this->assertSame(1, $manager->fresh()->unreadNotifications()->count());
    }

    public function test_demo_preset_seeds_unread_notifications_for_admin_and_manager(): void
    {
        config(['itam.demo_mode' => true]);

        app(DemoPresetService::class)->applyPreset(DemoPresetService::PRESET_SMALL);

        $admin = User::where('email', 'admin@itfleet.local')->firstOrFail();
        $manager = User::where('email', 'manager@itfleet.local')->firstOrFail();

        $this->assertGreaterThanOrEqual(3, $admin->unreadNotifications()->count());
        $this->assertGreaterThanOrEqual(3, $manager->unreadNotifications()->count());
    }
}
