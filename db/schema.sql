-- SentinelForge Database Schema (Supabase / PostgreSQL)

create extension if not exists pgcrypto;

-- 1. Competition sessions
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'fitcom')),
  session_code text unique not null,
  status text not null default 'draft' check (status in ('draft', 'running', 'paused', 'stopped')),
  started_at timestamptz,
  stopped_at timestamptz,
  duration_minutes int,
  created_at timestamptz not null default now()
);

-- Difficulty tier presets
create table if not exists difficulties (
  tier text primary key check (tier in ('easy', 'medium', 'hard', 'fitcom')),
  label text not null,
  check_count int not null,
  description text
);

-- 2. Participants
create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  name text not null,
  vm_id text,
  score int not null default 0,
  status text not null default 'active' check (status in ('active', 'disqualified', 'finished')),
  registered_at timestamptz not null default now(),
  baseline_snapshot jsonb,
  agent_token text,
  last_seen timestamptz
);

-- 3. Master list of 50 hardening checks
create table if not exists checks (
  id int primary key,
  code text unique not null,
  title text not null,
  description text,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'expert')),
  tier text not null check (tier in ('easy', 'medium', 'hard', 'fitcom')),
  points int not null,
  hint_basic text null,
  order_index int not null
);

-- 4. Check results per participant
create table if not exists participant_checks (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  check_id int not null references checks(id) on delete cascade,
  passed boolean not null default false,
  eligible boolean not null default true,
  evidence jsonb,
  last_checked_at timestamptz
);

-- 5. Audit trail
create table if not exists event_logs (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action text not null,
  target text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

-- 6. Anti-replay nonces
create table if not exists nonces (
  nonce text primary key,
  used_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Indexes
create index if not exists idx_participants_session_score
  on participants(session_id, score desc);

create unique index if not exists idx_participant_checks_participant_check
  on participant_checks(participant_id, check_id);

create index if not exists idx_nonces_expires_at
  on nonces(expires_at);

-- Leaderboard view
create or replace view leaderboard as
select
  p.id as participant_id,
  p.session_id,
  p.name as participant_name,
  s.name as session_name,
  p.score,
  p.status,
  row_number() over (partition by p.session_id order by p.score desc, p.registered_at asc) as rank
from participants p
join sessions s on s.id = p.session_id;

-- Cleanup expired nonces
create or replace function cleanup_expired_nonces()
returns integer
language plpgsql
as $$
declare
  deleted_count integer;
begin
  delete from nonces
  where expires_at < now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
