# BU Kampala Campus Church

[Open and install the public app](https://bu-kampala-campus-church.jake123490.chatgpt.site)

A progressive web app for Bible reading, Sabbath School, SDA hymns, Ellen G. White books, Kneeling Hearts and church events.

## Install and use

Everyone can read the live app without signing in. Open the app and choose Settings → Install app. On iPhone/iPad, use Safari → Share → Add to Home Screen, with Open as Web App enabled. Reading progress and personal notes stay on each device. Shared-content edits require the configured church editor. Notifications require sign-in and permission. Shared lessons and uploaded books require a connection; Settings offers a full KJV offline download.

## Source and supplied content

This repository publishes application code, original demonstration data and installation assets. Full book-content assets (including the KJV text), publisher covers, the imported hymn archive, quarterly lessons and December devotional collection are excluded from GitHub pending redistribution permission. The live app remains the user-facing installation. Source previews use a small demonstration devotional and the app's original hymn selection. The complete KJV and shared reading collections remain available in the live app. Add content you have permission to redistribute before deploying a separate copy. The source preview requires your own Bible JSON assets under public/bible/ for full Bible reading. No licence to publisher material is granted by this repository.

## Local preview

Requires Node.js 24; no npm dependencies.

```sh
node scripts/build.mjs
node scripts/preview.mjs
```

Open http://127.0.0.1:3104. The preview is read-only and uses an in-memory database. Server-backed features require Sites hosting and D1; GitHub Pages alone cannot run the database or editor. Publishing this repository does not automatically deploy changes to the live app.

## Production

Build output: dist/server/index.js. Schema migrations: drizzle/. Preserve your deployed D1 data. A fork must use its own Site project identity. Runtime variables: EDITOR_EMAIL (secret), PUSH_VAPID_JWK (secret), PUSH_SITE_ORIGIN and PUSH_SCHEDULER_READY. Never commit runtime secrets, subscriptions or personal data.

Editor writes and backups require verified platform identity matching EDITOR_EMAIL; anonymous users only read. The /api/reminders/dispatch clock accepts no event data or timing, throttles repeat checks, and only sends an already-due admin event once per subscription per day. The linked hourly schedule remains on the production app. Background push requires signed-in subscriptions and device permission.

Run node --test test/public-release.test.mjs after building to check installable icons and public-access protections. The additional integration tests are retained for deployments with the licensed content fixtures.
