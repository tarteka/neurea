CREATE TABLE "post" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"author_id" uuid NOT NULL,
	"content" text NOT NULL,
	"in_reply_to_id" uuid,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp (3) with time zone
);
--> statement-breakpoint
ALTER TABLE "post" ADD CONSTRAINT "post_author_id_local_account_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."local_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post" ADD CONSTRAINT "post_in_reply_to_id_post_id_fk" FOREIGN KEY ("in_reply_to_id") REFERENCES "public"."post"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_timeline_idx" ON "post" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "post"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "post_in_reply_to_idx" ON "post" USING btree ("in_reply_to_id");