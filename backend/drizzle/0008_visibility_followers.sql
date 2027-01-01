ALTER TABLE "local_account" ADD COLUMN "manually_approves_followers" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "media_type" text DEFAULT 'image/webp' NOT NULL;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "visibility" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "visibility" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "follower" ADD COLUMN "follow_uri" text;--> statement-breakpoint
ALTER TABLE "follower" ADD COLUMN "state" text DEFAULT 'accepted' NOT NULL;