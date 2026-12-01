App updates and usage
====================

Readers find release notes, manual update checks and update-notification preferences in Settings → App updates. The app checks at launch, when visible again, on reconnection and every fifteen minutes while visible. A downloaded release waits for Update now; Later hides the banner for that browser session. Saved Bible files, books and hymn recordings retain their independent caches.

Each build fingerprints the public assets, Worker modules and seed documents. It generates build-info.js and changes the service-worker cache automatically. Keep the same published URL. Edit public/release-notes.json with the release's user-facing changes before building and publishing. Publishing a new Site version is still required; a GitHub commit by itself is not a production deployment.

Optional release push alerts use encrypted Web Push, require sign-in and explicit browser permission, and have their own subscription table. They do not enable or disable prayer, devotional or personal-reading reminders. The existing five-minute GitHub clock calls /api/updates/dispatch as well as the personal reminder endpoint. Only the currently deployed release can be sent; clock requests accept no message input. Delivery claims prevent duplicate sends and retry failed deliveries. The scheduler and device may delay delivery. Test transport uses a stub; no test notification is sent to real users.

The signed-in owner opens Church admin → App usage dashboard. The API independently checks the owner identity; hiding the link is not the authorization boundary. Reports use Kampala dates, support up to 90 days, and count random device IDs rather than named people. New means first seen within retained history, not a verified first-ever install. Browser profiles and devices can count separately.

Usage collection stores only allowlisted section/content IDs, event and session UUIDs, time and bounded active seconds. It never sends searches, URLs, names, notes, prayer submissions or answers. The browser queues at most 400 events for seven days, sends batches of forty on reconnection, and the server deduplicates event UUIDs. Admin activity is excluded. Settings has an opt-out switch that removes queued activity and the local identifier. Activity is pruned after 90 days during ingestion and the scheduled update tick. Anonymous usage is approximate and client reported, not an audited installation counter.

Migration 0003_usage_and_updates is schema-only. The Site deployment applies it before the new Worker. Local previews apply it to their isolated SQLite fixture.
