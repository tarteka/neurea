CREATE TABLE "quote_authorization" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"post_id" uuid NOT NULL,
	"actor_uri" text NOT NULL,
	"quoting_uri" text NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "quote_authorization_once" UNIQUE("post_id","quoting_uri")
);
--> statement-breakpoint
ALTER TABLE "local_account" ADD COLUMN "quote_policy" text DEFAULT 'anyone' NOT NULL;--> statement-breakpoint
ALTER TABLE "quote_authorization" ADD CONSTRAINT "quote_authorization_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;