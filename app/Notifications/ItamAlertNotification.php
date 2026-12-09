<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class ItamAlertNotification extends Notification
{
    use Queueable;

    /**
     * @param  array<string, mixed>  $metadata
     */
    public function __construct(
        public string $alertType,
        public string $severity,
        public string $title,
        public string $message,
        public ?string $actionUrl = null,
        public array $metadata = [],
    ) {}

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => $this->alertType,
            'severity' => $this->severity,
            'title' => $this->title,
            'message' => $this->message,
            'action_url' => $this->actionUrl,
            'metadata' => $this->metadata,
        ];
    }
}
