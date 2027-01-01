CREATE TABLE "actor_key" (
	"account_id" uuid NOT NULL,
	"algorithm" text NOT NULL,
	"public_key" jsonb NOT NULL,
	"private_key_encrypted" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "actor_key_account_id_algorithm_pk" PRIMARY KEY("account_id","algorithm")
);
--> statement-breakpoint
CREATE TABLE "follower" (
	"actor_uri" text PRIMARY KEY NOT NULL,
	"inbox_uri" text NOT NULL,
	"shared_inbox_uri" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "actor_key" ADD CONSTRAINT "actor_key_account_id_local_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."local_account"("id") ON DELETE cascade ON UPDATE no action;