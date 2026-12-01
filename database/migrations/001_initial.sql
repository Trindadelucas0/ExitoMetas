BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id),
  email text NOT NULL, password_hash text NOT NULL, role text NOT NULL CHECK (role IN ('SUPERADMIN','ADMIN','MANAGER','EMPLOYEE')),
  active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,email)
);
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), user_id uuid NOT NULL REFERENCES users(id),
  token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id),
  name text NOT NULL, normalized_name text NOT NULL, color text NOT NULL DEFAULT '#FBBF24', icon text,
  active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,normalized_name)
);
CREATE TABLE IF NOT EXISTS employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), user_id uuid REFERENCES users(id),
  department_id uuid REFERENCES departments(id), full_name text NOT NULL, display_name text NOT NULL, avatar_url text,
  public_display text NOT NULL DEFAULT 'ALIAS_AVATAR' CHECK (public_display IN ('FULL','ALIAS_AVATAR','HIDDEN')),
  lifetime_xp integer NOT NULL DEFAULT 0 CHECK (lifetime_xp >= 0), active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS employee_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), employee_id uuid NOT NULL REFERENCES employees(id),
  alias text NOT NULL, normalized_alias text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,normalized_alias)
);
CREATE TABLE IF NOT EXISTS seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), name text NOT NULL,
  starts_on date NOT NULL, ends_on date NOT NULL, status text NOT NULL CHECK (status IN ('PLANNED','ACTIVE','REVIEW','CLOSED','ARCHIVED')),
  score_rule_version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), CHECK (ends_on >= starts_on)
);
CREATE TABLE IF NOT EXISTS imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), season_id uuid REFERENCES seasons(id),
  file_name text NOT NULL, file_hash text NOT NULL, mode text NOT NULL DEFAULT 'INCREMENTAL', competence text NOT NULL,
  period_start date NOT NULL, period_end date NOT NULL, reference_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('STAGED','BLOCKED','PUBLISHED','REVERTED','FAILED')),
  total_rows integer NOT NULL, unique_rows integer NOT NULL, created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz, UNIQUE(company_id,file_hash), CHECK (period_end >= period_start)
);
CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), identity_key text NOT NULL,
  client_code text NOT NULL, client_name text NOT NULL, client_cnpj text NOT NULL, department_id uuid REFERENCES departments(id),
  responsible_employee_id uuid REFERENCES employees(id), task_name text NOT NULL, normalized_task_name text NOT NULL, due_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('OPEN','COMPLETED','DISREGARDED','UNKNOWN')), first_seen_at timestamptz NOT NULL,
  on_time boolean NOT NULL, completed_with_fine boolean NOT NULL, completed_late boolean NOT NULL,
  last_seen_at timestamptz NOT NULL, completed_observed_at timestamptz, source_payload jsonb NOT NULL, UNIQUE(company_id,identity_key)
);
CREATE TABLE IF NOT EXISTS score_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), employee_id uuid NOT NULL REFERENCES employees(id),
  season_id uuid NOT NULL REFERENCES seasons(id), task_id uuid REFERENCES tasks(id), event_type text NOT NULL, points integer NOT NULL,
  rule_version integer NOT NULL, idempotency_key text NOT NULL, reason text NOT NULL, status text NOT NULL DEFAULT 'POSTED',
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,idempotency_key)
);
CREATE TABLE IF NOT EXISTS ranking_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), season_id uuid NOT NULL REFERENCES seasons(id),
  import_id uuid REFERENCES imports(id), methodology jsonb NOT NULL, captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ranking_entries (
  snapshot_id uuid NOT NULL REFERENCES ranking_snapshots(id) ON DELETE CASCADE, company_id uuid NOT NULL REFERENCES companies(id),
  employee_id uuid NOT NULL REFERENCES employees(id), position integer, previous_position integer, score numeric(5,2), xp integer NOT NULL,
  goal_progress numeric(6,2), completion_rate numeric(6,2), on_time_rate numeric(6,2), on_time_completed_tasks integer NOT NULL DEFAULT 0,
  fine_tasks integer NOT NULL DEFAULT 0, completed_late_tasks integer NOT NULL DEFAULT 0, open_overdue_tasks integer NOT NULL DEFAULT 0,
  ranking_eligibility text NOT NULL DEFAULT 'PROVISIONAL' CHECK (ranking_eligibility IN ('ELIGIBLE','PROVISIONAL','DISQUALIFIED','HIDDEN')),
  disqualification_reasons jsonb NOT NULL DEFAULT '[]', methodology text NOT NULL DEFAULT 'ON_TIME_RATE_V1', PRIMARY KEY(snapshot_id,employee_id)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id bigserial PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies(id), user_id uuid REFERENCES users(id),
  action text NOT NULL, resource_type text NOT NULL, resource_id text, result text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tv_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id), name text NOT NULL,
  token_hash text NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true, playlist jsonb NOT NULL DEFAULT '[]', last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE score_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE ranking_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE ranking_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tv_devices ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['departments','employees','employee_aliases','seasons','imports','tasks','score_ledger','ranking_snapshots','ranking_entries','audit_logs','tv_devices']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid) WITH CHECK (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;
COMMIT;
