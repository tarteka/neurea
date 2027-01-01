CREATE TABLE "header" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account_list" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account_list_member" (
	"list_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	CONSTRAINT "account_list_member_list_id_account_id_pk" PRIMARY KEY("list_id","account_id")
);
--> statement-breakpoint
CREATE TABLE "followed_tag" (
	"tag" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tag_server" (
	"host" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "remote_account" ADD COLUMN "header_url" text;--> statement-breakpoint
ALTER TABLE "remote_account" ADD COLUMN "fields" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "local_account" ADD COLUMN "fields" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "in_reply_to_uri" text;--> statement-breakpoint
ALTER TABLE "remote_post" ADD COLUMN "tags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "header" ADD CONSTRAINT "header_account_id_local_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."local_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_list_member" ADD CONSTRAINT "account_list_member_list_id_account_list_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."account_list"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_list_member" ADD CONSTRAINT "account_list_member_account_id_remote_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."remote_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "remote_post_reply_uri_idx" ON "remote_post" USING btree ("in_reply_to_uri");--> statement-breakpoint
CREATE INDEX "remote_post_tags_idx" ON "remote_post" USING gin ("tags");