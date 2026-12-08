-- SOL-56: an analytics report's cron fires at most once a day. Minute and
-- hour must be single numbers; the other three fields take numbers and
-- * , / - only. The API enforces the same shape (src/lib/cron.ts
-- REPORT_CRON_SHAPE) and also parses the cron with croner, rejecting one that
-- never fires; Postgres can't evaluate cron, so the database only checks the
-- shape.
--
-- Until now the API stored the cron with only its ends trimmed, so a cron can
-- hold runs of inner whitespace; the API now stores single spaces, and this
-- normalises existing rows to match before adding the CHECK.
--
-- drizzle-kit's output plus that UPDATE, wrapped in one DO block so it applies
-- atomically (see 0010's header). An existing report whose cron breaks the
-- new rule makes the CHECK fail, aborting the migration rather than keeping
-- the row: fix the row first.
DO $$
BEGIN
  UPDATE "analytics_reports"
  SET "cron" = regexp_replace(btrim("cron"), '\s+', ' ', 'g')
  WHERE "cron" <> regexp_replace(btrim("cron"), '\s+', ' ', 'g');

  ALTER TABLE "analytics_reports" ADD CONSTRAINT "analytics_reports_cron_check" CHECK ("analytics_reports"."cron" ~ '^[0-5]?[0-9] ([01]?[0-9]|2[0-3]) [0-9*,/-]+ [0-9*,/-]+ [0-9*,/-]+$');
END
$$;
