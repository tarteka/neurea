ALTER TABLE "instance_settings" ADD COLUMN "max_post_length" integer DEFAULT 500 NOT NULL;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "format" text DEFAULT 'plain' NOT NULL;