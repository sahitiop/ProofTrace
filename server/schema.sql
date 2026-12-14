CREATE TABLE IF NOT EXISTS `events` (
	`id` text PRIMARY KEY NOT NULL,
	`evidence_id` text NOT NULL,
	`seq` integer NOT NULL,
	`payload` text NOT NULL,
	`hash` text NOT NULL
);


CREATE UNIQUE INDEX IF NOT EXISTS `event_sequence` ON `events` (`evidence_id`,`seq`);

CREATE TABLE IF NOT EXISTS `evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`case_name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created` text NOT NULL,
	`hash` text NOT NULL,
	`manifest` text NOT NULL,
	`signature` text NOT NULL,
	`public_key` text NOT NULL,
	`entities` text NOT NULL
);

CREATE INDEX IF NOT EXISTS `evidence_owner_created` ON `evidence` (`owner`,`created`);
CREATE TABLE IF NOT EXISTS originals(id TEXT PRIMARY KEY, bytes BLOB NOT NULL);
