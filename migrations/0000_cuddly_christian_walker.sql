CREATE TABLE `links` (
	`slug` text PRIMARY KEY NOT NULL,
	`url` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`expiry` integer,
	`clicks` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL
);
