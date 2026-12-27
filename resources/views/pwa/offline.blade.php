<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="theme-color" content="#0e87cc">
        <title>Offline - {{ config('app.name', 'ITFleet') }}</title>
        <style>
            :root { color-scheme: light dark; }
            body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fafafa; color: #18181b; }
            @media (prefers-color-scheme: dark) { body { background: #09090b; color: #f4f4f5; } .card { background: #18181b; border-color: #27272a; } p { color: #a1a1aa; } }
            .card { max-width: 420px; margin: 24px; padding: 28px; border: 1px solid #e4e4e7; border-radius: 6px; background: #fff; }
            h1 { font-size: 18px; margin: 0 0 8px; }
            p { font-size: 13px; line-height: 1.6; margin: 0 0 18px; color: #52525b; }
            a, button { font: inherit; font-size: 13px; font-weight: 600; padding: 8px 14px; border-radius: 6px; border: 1px solid #0b71ac; background: #0b71ac; color: #fff; text-decoration: none; cursor: pointer; display: inline-block; }
            a.secondary { background: transparent; color: #347519; border-color: #347519; margin-left: 8px; }
        </style>
    </head>
    <body>
        <div class="card">
            <h1>You're offline</h1>
            <p>This page hasn't been saved for offline use yet. Pages you've already opened, such as the dashboard and inventory, are still available. Reconnect to load this one.</p>
            <button type="button" onclick="location.reload()">Try again</button>
            <a class="secondary" href="/dashboard">Open dashboard</a>
        </div>
    </body>
</html>
