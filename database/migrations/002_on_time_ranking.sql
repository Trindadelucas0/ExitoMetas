BEGIN;

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS on_time boolean NOT NULL DEFAULT false;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_with_fine boolean NOT NULL DEFAULT false;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_late boolean NOT NULL DEFAULT false;

ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS on_time_rate numeric(6,2);
ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS on_time_completed_tasks integer NOT NULL DEFAULT 0;
ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS fine_tasks integer NOT NULL DEFAULT 0;
ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS completed_late_tasks integer NOT NULL DEFAULT 0;
ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS open_overdue_tasks integer NOT NULL DEFAULT 0;
ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS ranking_eligibility text NOT NULL DEFAULT 'PROVISIONAL';
ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS disqualification_reasons jsonb NOT NULL DEFAULT '[]';
ALTER TABLE ranking_entries ADD COLUMN IF NOT EXISTS methodology text NOT NULL DEFAULT 'ON_TIME_RATE_V1';

DO $$ BEGIN
  ALTER TABLE ranking_entries ADD CONSTRAINT ranking_entries_eligibility_check
    CHECK (ranking_eligibility IN ('ELIGIBLE','PROVISIONAL','DISQUALIFIED','HIDDEN'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
