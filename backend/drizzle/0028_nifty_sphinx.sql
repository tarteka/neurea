CREATE TABLE "app_push_subscription" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"standard" boolean DEFAULT false NOT NULL,
	"alerts" jsonb NOT NULL,
	"policy" text DEFAULT 'all' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_push_subscription_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
ALTER TABLE "app_push_subscription" ADD CONSTRAINT "app_push_subscription_token_hash_oauth_token_token_hash_fk" FOREIGN KEY ("token_hash") REFERENCES "public"."oauth_token"("token_hash") ON DELETE cascade ON UPDATE no action;