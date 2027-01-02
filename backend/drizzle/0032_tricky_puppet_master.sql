ALTER TABLE "remote_post" ADD COLUMN "quote_uri" text;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "quote_authorization_uri" text;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "quote_approved" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "remote_post_quote_uri_idx" ON "remote_post" USING btree ("quote_uri");--> statement-breakpoint
CREATE INDEX "remote_post_quote_authorization_idx" ON "remote_post" USING btree ("quote_authorization_uri");