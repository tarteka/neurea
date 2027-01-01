CREATE TABLE "remote_account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_uri" text NOT NULL,
	"handle" text NOT NULL,
	"display_name" text NOT NULL,
	"bio_html" text NOT NULL,
	"avatar_url" text,
	"url" text NOT NULL,
	"inbox_uri" text NOT NULL,
	"shared_inbox_uri" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "remote_account_actor_uri_unique" UNIQUE("actor_uri")
);
--> statement-breakpoint
CREATE TABLE "remote_post" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"account_id" uuid NOT NULL,
	"uri" text NOT NULL,
	"content_html" text NOT NULL,
	"content_warning" text,
	"url" text NOT NULL,
	"has_attachments" boolean DEFAULT false NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"deleted_at" timestamp (3) with time zone,
	CONSTRAINT "remote_post_uri_unique" UNIQUE("uri")
);
--> statement-breakpoint
CREATE TABLE "following" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"follow_uri" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "following_follow_uri_unique" UNIQUE("follow_uri")
);
--> statement-breakpoint
ALTER TABLE "remote_post" ADD CONSTRAINT "remote_post_account_id_remote_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."remote_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "following" ADD CONSTRAINT "following_account_id_remote_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."remote_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "remote_post_account_idx" ON "remote_post" USING btree ("account_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);