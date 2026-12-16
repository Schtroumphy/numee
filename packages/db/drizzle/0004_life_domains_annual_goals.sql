CREATE TABLE "life_domains" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"emoji" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "life_domains_name_ck" CHECK (char_length(btrim("life_domains"."name", E' \t\r\n')) between 1 and 40),
	CONSTRAINT "life_domains_emoji_ck" CHECK ("life_domains"."emoji" is null or char_length("life_domains"."emoji") between 1 and 16),
	CONSTRAINT "life_domains_position_ck" CHECK ("life_domains"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "annual_goals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"domain_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"progress" smallint DEFAULT 0 NOT NULL,
	"image_path" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "annual_goals_year_ck" CHECK ("annual_goals"."year" between 2000 and 2100),
	CONSTRAINT "annual_goals_title_ck" CHECK (char_length(btrim("annual_goals"."title", E' \t\r\n')) between 1 and 120),
	CONSTRAINT "annual_goals_description_ck" CHECK ("annual_goals"."description" is null or char_length("annual_goals"."description") <= 2000),
	CONSTRAINT "annual_goals_progress_ck" CHECK ("annual_goals"."progress" between 0 and 100),
	CONSTRAINT "annual_goals_status_ck" CHECK ("annual_goals"."status" in ('active', 'archived')),
	CONSTRAINT "annual_goals_image_path_ck" CHECK ("annual_goals"."image_path" is null or (char_length("annual_goals"."image_path") <= 255 and "annual_goals"."image_path" ~ '^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*(/[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*)*$'))
);
--> statement-breakpoint
CREATE INDEX "life_domains_user_id_idx" ON "life_domains" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "life_domains_user_id_id_uq" ON "life_domains" USING btree ("user_id","id");--> statement-breakpoint
CREATE INDEX "life_domains_user_id_position_idx" ON "life_domains" USING btree ("user_id","position");--> statement-breakpoint
ALTER TABLE "life_domains" ADD CONSTRAINT "life_domains_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "annual_goals" ADD CONSTRAINT "annual_goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "annual_goals" ADD CONSTRAINT "annual_goals_domain_fk" FOREIGN KEY ("user_id","domain_id") REFERENCES "public"."life_domains"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "annual_goals_user_id_idx" ON "annual_goals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "annual_goals_user_id_year_status_idx" ON "annual_goals" USING btree ("user_id","year","status");--> statement-breakpoint
CREATE INDEX "annual_goals_user_id_domain_id_idx" ON "annual_goals" USING btree ("user_id","domain_id");