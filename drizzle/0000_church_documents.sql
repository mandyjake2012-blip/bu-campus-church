CREATE TABLE `church_documents` (
  `path` text PRIMARY KEY NOT NULL,
  `json` text,
  `deleted` integer DEFAULT 0 NOT NULL
);
