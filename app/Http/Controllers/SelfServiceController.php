<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\Device;
use App\Models\Employee;
use App\Models\LifecycleEvent;
use App\Models\User;
use App\Notifications\ItamAlertNotification;
use App\Services\AuditLogService;
use App\Services\WebhookDispatcher;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SelfServiceController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $employee = $user->employee()
            ->with([
                'roleProfile:id,name',
                'activeAssignments.device:id,asset_tag,asset_uuid,brand,model,device_type,serial_number,status,condition,location,last_attested_at,loss_incident_id',
                'activeLicenseAssignments.license:id,name,vendor,category,license_type,renewal_date',
            ])
            ->first();

        $assignedDevices = $employee
            ? $employee->activeAssignments->map(fn ($assignment) => [
                'assignment_id' => $assignment->id,
                'assigned_at' => $assignment->assigned_at,
                'expected_return_at' => $assignment->expected_return_at,
                'accessories' => $assignment->accessories,
                'device' => $assignment->device,
            ])->values()
            : collect();

        $assignedLicenses = $employee
            ? $employee->activeLicenseAssignments->map(fn ($assignment) => [
                'id' => $assignment->id,
                'assigned_at' => $assignment->assigned_at,
                'license' => $assignment->license,
            ])->values()
            : collect();

        return Inertia::render('SelfService/Index', [
            'employee' => $employee,
            'assigned_devices' => $assignedDevices,
            'assigned_licenses' => $assignedLicenses,
        ]);
    }

    public function attest(Request $request, Device $device): RedirectResponse
    {
        $employee = $this->resolveAuthorizedEmployee($request->user(), $device);

        $device->update(['last_attested_at' => now()]);

        AuditLogService::record(
            category: 'custody',
            action: 'custody.asset_attested',
            summary: "{$employee->name} confirmed possession of {$device->asset_tag}",
            subject: $device,
            subjectLabel: $device->asset_tag,
            metadata: ['employee_id' => $employee->id],
            request: $request,
        );

        return redirect()->back()->with('success', "Possession confirmed for {$device->asset_tag}.");
    }

    public function reportLostStolen(Request $request, Device $device): RedirectResponse
    {
        $employee = $this->resolveAuthorizedEmployee($request->user(), $device);

        $validated = $request->validate([
            'loss_incident_id' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $incidentId = ! empty($validated['loss_incident_id'])
            ? trim($validated['loss_incident_id'])
            : 'INC-LOST-'.now()->format('Ymd').'-'.strtoupper(Str::random(4));

        $fromStage = $device->lifecycle_stage;

        $device->update([
            'loss_incident_id' => $incidentId,
            'notes' => trim(($device->notes ? $device->notes."\n" : '')."[LOST/STOLEN {$incidentId}] ".($validated['notes'] ?? 'Reported via employee self-service.')),
        ]);

        LifecycleEvent::create([
            'device_id' => $device->id,
            'from_stage' => $fromStage,
            'to_stage' => $fromStage,
            'changed_by_user_id' => $request->user()?->id,
            'notes' => "Reported Lost/Stolen by {$employee->name} (Incident: {$incidentId}).",
        ]);

        AuditLogService::record(
            category: 'custody',
            action: 'custody.reported_lost_stolen',
            summary: "{$employee->name} reported {$device->asset_tag} as Lost / Stolen ({$incidentId})",
            subject: $device,
            subjectLabel: $device->asset_tag,
            metadata: [
                'employee_id' => $employee->id,
                'loss_incident_id' => $incidentId,
                'notes' => $validated['notes'] ?? null,
            ],
            request: $request,
        );

        $recipients = User::query()
            ->where('is_active', true)
            ->whereIn('role', [UserRole::Admin->value, UserRole::Manager->value])
            ->get();

        if ($recipients->isNotEmpty()) {
            Notification::send($recipients, new ItamAlertNotification(
                alertType: 'asset.lost_stolen',
                severity: 'danger',
                title: "Lost / Stolen Asset Reported: {$device->asset_tag}",
                message: "{$employee->name} reported {$device->asset_tag} ({$device->brand} {$device->model}) lost/stolen under incident {$incidentId}.",
                actionUrl: "/devices/{$device->id}",
                metadata: ['device_id' => $device->id, 'loss_incident_id' => $incidentId],
            ));
        }

        WebhookDispatcher::dispatch('asset.lost_stolen', [
            'device_id' => $device->id,
            'asset_tag' => $device->asset_tag,
            'asset_uuid' => $device->asset_uuid,
            'employee_id' => $employee->id,
            'employee_name' => $employee->name,
            'loss_incident_id' => $incidentId,
        ]);

        return redirect()->back()->with('success', "Incident {$incidentId} logged and Security/IT notified.");
    }

    private function resolveAuthorizedEmployee(User $user, Device $device): Employee
    {
        $employee = $user->employee;
        if (! $employee) {
            abort(403, 'No employee record is linked to your user account.');
        }

        $isAssigned = $employee->activeAssignments()->where('device_id', $device->id)->exists();
        if (! $isAssigned) {
            abort(403, 'You may only act on hardware assets currently assigned to you.');
        }

        return $employee;
    }
}
