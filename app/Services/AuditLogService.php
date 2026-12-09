<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class AuditLogService
{
    /**
     * Record an immutable enterprise ITAM audit trail entry.
     *
     * @param  array<string, mixed>|null  $metadata
     */
    public static function record(
        string $category,
        string $action,
        string $summary,
        ?Model $subject = null,
        ?string $subjectLabel = null,
        ?array $metadata = null,
        ?User $actor = null,
        ?Request $request = null,
    ): AuditLog {
        $resolvedRequest = $request ?? (app()->bound('request') ? request() : null);
        $resolvedActor = $actor ?? ($resolvedRequest?->user() instanceof User ? $resolvedRequest->user() : null);

        $subjectType = $subject ? class_basename($subject) : null;
        $subjectId = $subject?->getKey();

        return AuditLog::create([
            'user_id' => $resolvedActor?->id,
            'actor_name' => $resolvedActor?->name ?? 'System',
            'actor_role' => $resolvedActor?->role?->value ?? (is_string($resolvedActor?->role) ? $resolvedActor->role : 'system'),
            'category' => $category,
            'action' => $action,
            'subject_type' => $subjectType,
            'subject_id' => is_numeric($subjectId) ? (int) $subjectId : null,
            'subject_label' => $subjectLabel,
            'summary' => $summary,
            'metadata' => $metadata,
            'ip_address' => $resolvedRequest?->ip(),
            'created_at' => now(),
        ]);
    }
}
