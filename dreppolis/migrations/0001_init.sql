CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `threads` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`created_at` integer NOT NULL,
	`on_chain_tally_json` text,
	`ingested_at` integer
);
--> statement-breakpoint
CREATE TABLE `statements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`thread_id` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`moderated` integer DEFAULT 0,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `statements_thread_idx` ON `statements` (`thread_id`);
--> statement-breakpoint
CREATE TABLE `votes` (
	`voter_id` text NOT NULL,
	`statement_id` integer NOT NULL,
	`value` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`voter_id`, `statement_id`)
);
--> statement-breakpoint
CREATE TABLE `clusters` (
	`thread_id` text NOT NULL,
	`voter_id` text NOT NULL,
	`x` real,
	`y` real,
	`group_id` integer,
	`computed_at` integer,
	PRIMARY KEY(`thread_id`, `voter_id`)
);
--> statement-breakpoint
CREATE TABLE `auth_nonces` (
	`nonce` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`expires_at` integer NOT NULL
);
