CREATE TRIGGER life_domains_set_updated_at BEFORE UPDATE ON "life_domains" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER annual_goals_set_updated_at BEFORE UPDATE ON "annual_goals" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
