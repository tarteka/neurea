CREATE TABLE "poll_vote" (
	"post_id" uuid NOT NULL,
	"actor_uri" text NOT NULL,
	"option" integer NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "poll_vote_post_id_actor_uri_option_pk" PRIMARY KEY("post_id","actor_uri","option")
);
--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "poll" jsonb;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "poll_sent_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "poll" jsonb;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "own_votes" jsonb;--> statement-breakpoint
ALTER TABLE "poll_vote" ADD CONSTRAINT "poll_vote_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;