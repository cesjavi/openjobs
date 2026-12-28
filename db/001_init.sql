BEGIN;
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email_hash text NOT NULL UNIQUE,
  email_enc text NOT NULL,
  name_enc text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data_enc text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  alert_consent_at timestamptz
);

CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL,
  source_id text NOT NULL,
  url text NOT NULL,
  title text NOT NULL,
  company text NOT NULL,
  location text NOT NULL,
  description text NOT NULL,
  salary text NOT NULL DEFAULT '',
  category text NOT NULL CONSTRAINT jobs_category_check CHECK (category IN ('backend','frontend','fullstack','datos','devops','mobile','ia','atencion','oficios','belleza','logistica','administracion','otros')),
  pay text NOT NULL CHECK (pay IN ('usd_eur','otra','sin_informar')),
  score integer NOT NULL,
  area text NOT NULL CHECK (area IN ('Remoto','Europa','Latinoamérica','EE.UU. / Canadá','Local')),
  warnings jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'nueva' CHECK (status IN ('nueva','guardada','descartada')),
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  notified_at timestamptz,
  UNIQUE (user_id, url)
);
CREATE INDEX IF NOT EXISTS jobs_user_order ON jobs(user_id, status, score DESC, first_seen DESC);
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_category_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_category_check CHECK (category IN ('backend','frontend','fullstack','datos','devops','mobile','ia','atencion','oficios','belleza','logistica','administracion','otros'));

CREATE TABLE IF NOT EXISTS job_keys (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key text NOT NULL,
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS cvs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('general','internacional','especializado')),
  filename_enc text NOT NULL,
  sha256 text NOT NULL,
  encrypted text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cvs_user_active_category ON cvs(user_id, category) WHERE active;

CREATE TABLE IF NOT EXISTS drafts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id uuid NOT NULL UNIQUE REFERENCES jobs(id) ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 1,
  payload_enc text NOT NULL,
  cv_id uuid NOT NULL REFERENCES cvs(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deliveries (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('application','digest')),
  job_id uuid UNIQUE REFERENCES jobs(id) ON DELETE CASCADE,
  dedupe_key text NOT NULL UNIQUE,
  recipient_hash text NOT NULL,
  payload_enc text NOT NULL,
  approval_enc text,
  approved boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'sending' CHECK (state IN ('sending','sent','uncertain')),
  created_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz NOT NULL DEFAULT now() + interval '2 minutes',
  provider_id text,
  last_error text,
  sent_at timestamptz,
  CHECK (kind <> 'application' OR (job_id IS NOT NULL AND approved = true AND approval_enc IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS deliveries_user_created ON deliveries(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS search_runs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  state text NOT NULL DEFAULT 'running',
  found integer NOT NULL DEFAULT 0,
  added integer NOT NULL DEFAULT 0,
  detail text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS search_runs_user_started ON search_runs(user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS locks (
  name text PRIMARY KEY,
  token uuid NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS cron_days (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day text NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket text PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);
COMMIT;
