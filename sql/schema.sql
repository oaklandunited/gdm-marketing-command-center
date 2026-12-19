-- GDM Marketing Command Center: Postgres schema (as applied in Floot, Dec 18, 2026)

CREATE TYPE brand_type AS ENUM ('own', 'client');
CREATE TYPE brand_status AS ENUM ('not_connected', 'connecting', 'live', 'paused', 'archived');
CREATE TYPE sync_status AS ENUM ('running', 'succeeded', 'failed');
CREATE TYPE draft_status AS ENUM ('draft', 'pending_approval', 'scheduled', 'failed', 'rejected', 'cancelled');
CREATE TYPE draft_source AS ENUM ('composer', 'spreadsheet');

CREATE TABLE brands (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  brand_type brand_type NOT NULL DEFAULT 'own',
  status brand_status NOT NULL DEFAULT 'not_connected',
  zernio_profile_id text UNIQUE,
  color text NOT NULL DEFAULT '#8a8579',
  domain text,
  monthly_ad_cap numeric(12, 2),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE social_accounts (
  id serial PRIMARY KEY,
  zernio_account_id text NOT NULL UNIQUE,
  zernio_profile_id text NOT NULL,
  brand_id integer REFERENCES brands(id) ON DELETE SET NULL,
  platform text NOT NULL,
  username text,
  display_name text,
  connection_status text,
  health_status text,
  needs_reconnect boolean NOT NULL DEFAULT false,
  token_expires_at timestamptz,
  followers_count integer,
  issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_synced_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ad_accounts (
  id serial PRIMARY KEY,
  zernio_ad_account_id text NOT NULL UNIQUE,
  zernio_profile_id text NOT NULL,
  brand_id integer REFERENCES brands(id) ON DELETE SET NULL,
  platform text NOT NULL,
  name text,
  currency text,
  platform_ad_account_id text,
  last_synced_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE metric_snapshots (
  id serial PRIMARY KEY,
  brand_id integer NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  period_days integer NOT NULL,
  from_date date NOT NULL,
  to_date date NOT NULL,
  exposure_metric text,
  exposure bigint NOT NULL DEFAULT 0,
  followers_total integer NOT NULL DEFAULT 0,
  followers_gained integer NOT NULL DEFAULT 0,
  engagement_rate numeric(8, 4) NOT NULL DEFAULT 0,
  posts_published integer NOT NULL DEFAULT 0,
  prev_exposure bigint NOT NULL DEFAULT 0,
  prev_followers_gained integer NOT NULL DEFAULT 0,
  prev_engagement_rate numeric(8, 4) NOT NULL DEFAULT 0,
  prev_posts_published integer NOT NULL DEFAULT 0,
  data_as_of timestamptz,
  captured_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, period_days)
);

CREATE TABLE posts (
  id serial PRIMARY KEY,
  zernio_post_id text NOT NULL UNIQUE,
  zernio_profile_id text,
  brand_id integer REFERENCES brands(id) ON DELETE SET NULL,
  status text NOT NULL,
  content text,
  platforms text[] NOT NULL DEFAULT '{}',
  scheduled_for timestamptz,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_status_scheduled_idx ON posts (status, scheduled_for);

CREATE TABLE ad_daily (
  id serial PRIMARY KEY,
  zernio_ad_account_id text NOT NULL,
  brand_id integer REFERENCES brands(id) ON DELETE SET NULL,
  date date NOT NULL,
  currency text,
  spend numeric(14, 2) NOT NULL DEFAULT 0,
  impressions bigint NOT NULL DEFAULT 0,
  clicks bigint NOT NULL DEFAULT 0,
  conversions numeric(14, 2) NOT NULL DEFAULT 0,
  UNIQUE (zernio_ad_account_id, date)
);
CREATE INDEX ad_daily_date_idx ON ad_daily (date);

CREATE TABLE sync_runs (
  id serial PRIMARY KEY,
  status sync_status NOT NULL DEFAULT 'running',
  triggered_by text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text
);

CREATE TABLE post_drafts (
  id serial PRIMARY KEY,
  brand_id integer NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  status draft_status NOT NULL DEFAULT 'pending_approval',
  source draft_source NOT NULL DEFAULT 'composer',
  batch_label text,
  content text NOT NULL,
  targets jsonb NOT NULL DEFAULT '[]'::jsonb,
  media_urls text[] NOT NULL DEFAULT '{}',
  first_comment text,
  scheduled_for timestamptz,
  use_queue boolean NOT NULL DEFAULT false,
  validation jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by_id text NOT NULL,
  created_by_name text,
  decided_by_id text,
  decided_by_name text,
  decided_at timestamptz,
  reject_reason text,
  zernio_post_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX post_drafts_status_idx ON post_drafts (status, scheduled_for);
CREATE INDEX post_drafts_brand_idx ON post_drafts (brand_id);

CREATE TABLE activity_log (
  id serial PRIMARY KEY,
  actor_id text NOT NULL,
  actor_name text,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_log_created_idx ON activity_log (created_at DESC);

-- Seed brands (chip colors for wpb, gsd and ccd are assumed)
INSERT INTO brands (slug, name, brand_type, status, color, domain, monthly_ad_cap, notes) VALUES
  ('wpb', 'Web Palm Beaches', 'own', 'not_connected', '#2f6db3', 'webpalmbeaches.com', NULL, 'Palm Beach County.'),
  ('gsd', 'Grand Strand Digital', 'own', 'not_connected', '#1f9e8f', 'grandstranddigital.com', NULL, 'Myrtle Beach and the Grand Strand.'),
  ('ccd', 'Capitol CoDesign', 'own', 'not_connected', '#6b5bd2', 'capitolcodesign.com', NULL, 'Parent agency brand.'),
  ('tpb', 'Tech Palm Beaches', 'own', 'not_connected', '#ff8a1f', 'techpalmbeaches.com', 1500, 'Lead offer: AI Opportunity Audit. No prices in ads until final.'),
  ('tsg', 'The Silver Gap', 'own', 'not_connected', '#ff5000', 'thesilvergap.com', NULL, 'LinkedIn first, plus Facebook and Instagram.'),
  ('fcd', 'First Choice Drain Cleaning', 'client', 'not_connected', '#4a90c2', NULL, NULL, 'Client.');
