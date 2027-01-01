CREATE TABLE "block" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "block_kind_value" UNIQUE("kind","value")
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"kind" text NOT NULL,
	"account_id" uuid NOT NULL,
	"post_id" uuid,
	"remote_post_id" uuid,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "notification_once" UNIQUE NULLS NOT DISTINCT("kind","account_id","post_id","remote_post_id")
);
--> statement-breakpoint
CREATE TABLE "boost" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"account_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"activity_uri" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "boost_activity_uri_unique" UNIQUE("activity_uri"),
	CONSTRAINT "boost_once" UNIQUE("account_id","post_id")
);
--> statement-breakpoint
CREATE TABLE "reaction" (
	"post_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"activity_uri" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reaction_post_id_kind_pk" PRIMARY KEY("post_id","kind")
);
--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "mentions" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_account_id_remote_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."remote_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_remote_post_id_remote_post_id_fk" FOREIGN KEY ("remote_post_id") REFERENCES "public"."remote_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boost" ADD CONSTRAINT "boost_account_id_remote_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."remote_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boost" ADD CONSTRAINT "boost_post_id_remote_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."remote_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reaction" ADD CONSTRAINT "reaction_post_id_remote_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."remote_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "boost_timeline_idx" ON "boost" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);