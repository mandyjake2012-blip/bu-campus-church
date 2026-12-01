CREATE TABLE usage_events (id TEXT PRIMARY KEY NOT NULL, visitor TEXT NOT NULL, session TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, section TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', seconds INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX usage_events_time ON usage_events(at);
--> statement-breakpoint
CREATE INDEX usage_events_visitor ON usage_events(visitor,at);
--> statement-breakpoint
CREATE TABLE update_subscriptions (endpoint TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, last_release TEXT NOT NULL, claim_until INTEGER NOT NULL DEFAULT 0);
