BEGIN;

ALTER TABLE imports ADD COLUMN IF NOT EXISTS period_start date;
ALTER TABLE imports ADD COLUMN IF NOT EXISTS period_end date;

UPDATE imports
SET period_start = COALESCE(period_start, (competence || '-01')::date),
    period_end = COALESCE(period_end, reference_date)
WHERE period_start IS NULL OR period_end IS NULL;

ALTER TABLE imports ALTER COLUMN period_start SET NOT NULL;
ALTER TABLE imports ALTER COLUMN period_end SET NOT NULL;

DO $$ BEGIN
  ALTER TABLE imports ADD CONSTRAINT imports_period_check CHECK (period_end >= period_start);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
