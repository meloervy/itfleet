<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Default Financial & Lifecycle Settings
    |--------------------------------------------------------------------------
    */
    'currency' => env('ITAM_CURRENCY', 'PHP'),
    'default_purchase_cost' => (float) env('ITAM_DEFAULT_PURCHASE_COST', 65000.00),
    'warranty_warning_days' => (int) env('ITAM_WARRANTY_WARNING_DAYS', 60),
    'demo_mode' => filter_var(env('ITFLEET_DEMO_MODE', false), FILTER_VALIDATE_BOOLEAN),
    'allow_live_webhooks_in_demo' => filter_var(env('ITFLEET_ALLOW_LIVE_WEBHOOKS_IN_DEMO', false), FILTER_VALIDATE_BOOLEAN),
    'allow_self_registration' => filter_var(env('ITFLEET_ALLOW_SELF_REGISTRATION', false), FILTER_VALIDATE_BOOLEAN),
    'default_demo_preset' => env('ITFLEET_DEMO_PRESET', 'small'),
];
