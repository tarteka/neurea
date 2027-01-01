CREATE TABLE "bookmark" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"post_id" uuid,
	"remote_post_id" uuid,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookmark_post_id_unique" UNIQUE("post_id"),
	CONSTRAINT "bookmark_remote_post_id_unique" UNIQUE("remote_post_id"),
	CONSTRAINT "bookmark_one_target" CHECK (num_nonnulls("bookmark"."post_id", "bookmark"."remote_post_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "bookmark" ADD CONSTRAINT "bookmark_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmark" ADD CONSTRAINT "bookmark_remote_post_id_remote_post_id_fk" FOREIGN KEY ("remote_post_id") REFERENCES "public"."remote_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookmark_created_idx" ON "bookmark" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);