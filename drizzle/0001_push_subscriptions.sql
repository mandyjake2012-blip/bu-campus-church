CREATE TABLE `push_subscriptions` (
  `endpoint` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `last_sent` text DEFAULT '' NOT NULL,
  `claim_until` integer
);
CREATE TABLE `reminder_state` (
  `id` text PRIMARY KEY NOT NULL,
  `last_checked` integer NOT NULL,
  `result` text NOT NULL
);
