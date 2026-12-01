BEGIN;
CREATE TABLE IF NOT EXISTS productivity_state (
  company_id uuid PRIMARY KEY REFERENCES companies(id),
  state jsonb NOT NULL
);
ALTER TABLE productivity_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE productivity_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON productivity_state;
CREATE POLICY tenant_isolation ON productivity_state
  USING (company_id = nullif(current_setting('app.company_id', true), '')::uuid)
  WITH CHECK (company_id = nullif(current_setting('app.company_id', true), '')::uuid);
COMMIT;
