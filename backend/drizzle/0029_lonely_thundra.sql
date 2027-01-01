ALTER TABLE "remote_account" ADD COLUMN "emojis" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "emojis" jsonb DEFAULT '[]'::jsonb NOT NULL;