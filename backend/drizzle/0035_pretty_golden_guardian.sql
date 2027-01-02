CREATE TABLE "muted_thread" (
	"uri" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
