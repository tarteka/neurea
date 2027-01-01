CREATE TABLE "client_marker" (
	"timeline" text PRIMARY KEY NOT NULL,
	"last_read_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "dismissed_at" timestamp with time zone;