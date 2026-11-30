CREATE TABLE prayer_requests (id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new');
--> statement-breakpoint
CREATE INDEX prayer_requests_created ON prayer_requests(created_at DESC);
--> statement-breakpoint
CREATE INDEX prayer_requests_user_time ON prayer_requests(user_id,created_at);
--> statement-breakpoint
CREATE TABLE personal_routines (user_id TEXT PRIMARY KEY NOT NULL, settings TEXT NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE routine_deliveries (endpoint TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, claim_until INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(endpoint,kind,day));
--> statement-breakpoint
ALTER TABLE push_subscriptions ADD COLUMN p256dh TEXT;
--> statement-breakpoint
ALTER TABLE push_subscriptions ADD COLUMN auth TEXT;
--> statement-breakpoint
ALTER TABLE push_subscriptions ADD COLUMN daily_event INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE push_subscriptions ADD COLUMN routine_enabled INTEGER NOT NULL DEFAULT 0;
