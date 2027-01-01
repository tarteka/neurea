ALTER TABLE "post" ADD COLUMN "content_warning" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "sensitive" boolean DEFAULT false NOT NULL;