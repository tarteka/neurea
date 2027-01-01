CREATE TABLE "restriction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"label" text NOT NULL,
	"silenced" boolean DEFAULT false NOT NULL,
	"sensitive" boolean DEFAULT false NOT NULL,
	"reject_media" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "restriction_kind_value" UNIQUE("kind","value")
);
--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "sensitive" boolean DEFAULT false NOT NULL;