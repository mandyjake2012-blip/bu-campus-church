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


## Angel reminders and private prayer inbox

Home and Settings link to My daily rhythm: choose times, weekdays and timezone for Bible reading, devotion, lessons and prayer. The procedural 3D angel appears in the open app. Standard encrypted device notifications work when closed after sign-in and permission. Daily check-ins earn 10 personal moments, streaks and badges. Reduced motion is supported; reward history is included in personal backups. Three.js r180 retains its MIT licence under public/vendor/.

The personal-reminders GitHub workflow checks the narrowly scoped public clock every five minutes; delivery is best-effort and can be delayed. Enable COMPANION_SCHEDULER_READY only after connecting the clock. The older Daily Devotional cloud schedule is independent and its paused state is preserved.

Kneeling Hearts includes Prayer requests and Thanksgiving. Signed-in readers can submit; only the configured church admin can read or update the separate private inbox. No private messages, schedules, subscriptions or runtime keys are stored in this repository. The public document API and church backup exclude the private inbox. Apply the new schema-only migration before deploying. Admin path: Settings → Church editor tools → Church admin → Private prayer inbox.
