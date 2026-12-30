CREATE TABLE `limits` (
	`bucket` text PRIMARY KEY NOT NULL,
	`window` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `links` ADD `browser` text;--> statement-breakpoint
CREATE INDEX `browser_links` ON `links` (`browser`,`created`);