CREATE TABLE rooms (
  code TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  body TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX rooms_updated ON rooms (updated);
