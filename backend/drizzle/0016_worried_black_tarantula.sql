CREATE TABLE "link_card" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"title" text,
	"description" text DEFAULT '' NOT NULL,
	"image" "bytea",
	"fetched_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "link_card_url_unique" UNIQUE("url")
);
