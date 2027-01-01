CREATE TABLE "relay" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"inbox_uri" text NOT NULL,
	"follow_uri" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"actor_uri" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "relay_inbox_uri_unique" UNIQUE("inbox_uri"),
	CONSTRAINT "relay_follow_uri_unique" UNIQUE("follow_uri")
);
--> statement-breakpoint
CREATE INDEX "remote_post_public_idx" ON "remote_post" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "remote_post"."visibility" = 'public' and "remote_post"."deleted_at" is null;