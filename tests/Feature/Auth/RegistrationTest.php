<?php

namespace Tests\Feature\Auth;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_is_disabled_by_default(): void
    {
        config()->set('itam.allow_self_registration', false);

        $this->get('/register')->assertForbidden();

        $this->post('/register', [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
        ])->assertForbidden();

        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'test@example.com']);
    }

    public function test_registration_screen_can_be_rendered_when_enabled(): void
    {
        config()->set('itam.allow_self_registration', true);

        $response = $this->get('/register');

        $response->assertStatus(200);
    }

    public function test_new_users_receive_inactive_employee_role_and_require_approval_when_enabled(): void
    {
        config()->set('itam.allow_self_registration', true);

        $response = $this->post('/register', [
            'name' => 'IT Specialist',
            'email' => 'specialist@itfleet.local',
            'role' => 'admin',
            'department' => 'Hardware Asset Lifecycle',
            'password' => 'password',
            'password_confirmation' => 'password',
        ]);

        $this->assertGuest();
        $this->assertDatabaseHas('users', [
            'email' => 'specialist@itfleet.local',
            'role' => 'employee',
            'is_active' => false,
            'department' => 'Hardware Asset Lifecycle',
        ]);
        $response->assertRedirect(route('login', absolute: false));
    }
}
