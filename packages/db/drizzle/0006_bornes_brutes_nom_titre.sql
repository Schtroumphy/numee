ALTER TABLE "life_domains" DROP CONSTRAINT "life_domains_name_ck";--> statement-breakpoint
ALTER TABLE "annual_goals" DROP CONSTRAINT "annual_goals_title_ck";--> statement-breakpoint
ALTER TABLE "life_domains" ADD CONSTRAINT "life_domains_name_ck" CHECK (char_length("life_domains"."name") <= 40 and char_length(btrim("life_domains"."name", E' \t\r\n')) between 1 and 40);--> statement-breakpoint
ALTER TABLE "annual_goals" ADD CONSTRAINT "annual_goals_title_ck" CHECK (char_length("annual_goals"."title") <= 120 and char_length(btrim("annual_goals"."title", E' \t\r\n')) between 1 and 120);