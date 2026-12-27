<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('itam:run-governance-checks')->dailyAt('07:00')->withoutOverlapping();
Schedule::command('itam:backup-sqlite')->hourly()->withoutOverlapping();
