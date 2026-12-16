CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"timezone" text DEFAULT 'Europe/Paris' NOT NULL,
	"week_start" smallint DEFAULT 1 NOT NULL,
	"review_day" smallint DEFAULT 7 NOT NULL,
	"load_threshold" smallint DEFAULT 12 NOT NULL,
	"load_points" jsonb DEFAULT '{"appointment":1,"outing":1,"todo":1,"sport":1}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_settings_week_start_ck" CHECK ("user_settings"."week_start" between 1 and 7),
	CONSTRAINT "user_settings_review_day_ck" CHECK ("user_settings"."review_day" between 1 and 7),
	CONSTRAINT "user_settings_load_threshold_ck" CHECK ("user_settings"."load_threshold" > 0)
);
--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_uq" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "user_settings_user_id_uq" ON "user_settings" USING btree ("user_id");