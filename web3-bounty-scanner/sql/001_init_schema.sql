-- Web3 Bug Bounty Scanner - schema
--
-- Mounted into the supabase-db container at
-- /docker-entrypoint-initdb.d/init-scripts/100-bounty-schema.sql, so it runs
-- automatically (after roles.sql / jwt.sql) the first time the `db` volume is
-- initialized. To re-run manually against a running container:
--   docker compose exec -T db psql -U postgres -d postgres < sql/001_init_schema.sql

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- repos: every GitHub repository the scanner has found, new or already known
-- ---------------------------------------------------------------------------
create table if not exists public.repos (
  id                 uuid primary key default gen_random_uuid(),
  github_id          bigint not null unique,
  full_name          text not null unique,          -- e.g. "org/repo"
  html_url           text not null,
  description        text,
  primary_language   text,
  topics             text[] not null default '{}',
  stargazers_count   integer not null default 0,
  is_archived        boolean not null default false,
  is_fork            boolean not null default false,
  status             text not null default 'active'
                        check (status in ('active', 'inactive', 'removed', 'rejected')),
  rejection_reason   text,                             -- why screening rejected it, prefixed with the category
  screened_at        timestamptz,                       -- last time it went through the screening gate
  discovery_source   text,                            -- which search query/strategy found it
  discovered_at      timestamptz not null default now(),
  last_scanned_at    timestamptz,                      -- last time it went through the fetch+parse pipeline
  last_checked_at    timestamptz,                       -- last time it was looked at at all (incl. no-op master rescans)
  notes              text
);

create index if not exists idx_repos_status on public.repos (status);
create index if not exists idx_repos_last_scanned_at on public.repos (last_scanned_at);
create index if not exists idx_repos_rejected on public.repos (screened_at) where status = 'rejected';

-- ---------------------------------------------------------------------------
-- bounty_programs: one row per bounty-relevant source file found in a repo
-- (usually SECURITY.md, but a repo could reference an external program too)
-- ---------------------------------------------------------------------------
create table if not exists public.bounty_programs (
  id                   uuid primary key default gen_random_uuid(),
  repo_id              uuid not null references public.repos (id) on delete cascade,
  platform             text not null default 'unknown'
                          check (platform in (
                            'immunefi', 'code4rena', 'sherlock', 'cantina',
                            'hackenproof', 'hats_finance', 'native', 'unknown'
                          )),
  program_url          text,                          -- link to the bounty page itself, if referenced
  source_file_path     text,                           -- e.g. "SECURITY.md", ".github/SECURITY.md", "README.md"
  source_content_hash  text,                           -- sha256 of the raw fetched file, used for change detection
  title                text,
  summary              text,
  scope_summary        text,                           -- free-text summary of in/out-of-scope contracts, code, assets
  contact              text,                           -- disclosure email / contact info, if listed
  currency             text default 'USD',
  min_reward_usd       numeric,
  max_reward_usd       numeric,
  kyc_required         boolean,
  is_active            boolean not null default true,
  parsed_by            text not null default 'llm'
                          check (parsed_by in ('llm', 'regex', 'manual')),
  parse_confidence     numeric check (parse_confidence between 0 and 1),
  needs_review         boolean not null default false, -- set true when parsing failed/low-confidence
  raw_content          text,                            -- full raw file content, always retained even if parsing fails
  first_seen_at        timestamptz not null default now(),
  last_verified_at     timestamptz not null default now(), -- last time we re-checked and content was unchanged
  last_updated_at      timestamptz not null default now(),  -- last time the content actually changed
  unique (repo_id, source_file_path)
);

create index if not exists idx_bounty_programs_repo_id on public.bounty_programs (repo_id);
create index if not exists idx_bounty_programs_platform on public.bounty_programs (platform);
create index if not exists idx_bounty_programs_needs_review on public.bounty_programs (needs_review) where needs_review;

-- ---------------------------------------------------------------------------
-- bounty_reward_tiers: per-severity reward ranges for a bounty program
-- ---------------------------------------------------------------------------
create table if not exists public.bounty_reward_tiers (
  id                  uuid primary key default gen_random_uuid(),
  bounty_program_id   uuid not null references public.bounty_programs (id) on delete cascade,
  severity            text not null,   -- "critical" / "high" / "medium" / "low" / "informational" / custom label
  reward_min          numeric,
  reward_max          numeric,
  currency            text default 'USD',
  notes               text
);

create index if not exists idx_bounty_reward_tiers_program_id on public.bounty_reward_tiers (bounty_program_id);

-- ---------------------------------------------------------------------------
-- bounty_program_history: change log, written whenever a master rescan finds
-- that a program's source content hash changed
-- ---------------------------------------------------------------------------
create table if not exists public.bounty_program_history (
  id                  uuid primary key default gen_random_uuid(),
  bounty_program_id   uuid not null references public.bounty_programs (id) on delete cascade,
  changed_at          timestamptz not null default now(),
  previous_hash       text,
  new_hash            text,
  diff_summary        text,
  raw_snapshot        text   -- raw content at the time of the change, for audit trail
);

create index if not exists idx_bounty_program_history_program_id on public.bounty_program_history (bounty_program_id);

-- ---------------------------------------------------------------------------
-- scan_runs: one row per workflow execution, for observability
-- ---------------------------------------------------------------------------
create table if not exists public.scan_runs (
  id                 uuid primary key default gen_random_uuid(),
  run_type           text not null check (run_type in ('incremental', 'master_rescan')),
  started_at         timestamptz not null default now(),
  finished_at        timestamptz,
  repos_discovered   integer not null default 0,
  repos_updated      integer not null default 0,
  errors             jsonb not null default '[]',
  status             text not null default 'running'
                        check (status in ('running', 'success', 'failed'))
);

-- ---------------------------------------------------------------------------
-- keep last_updated_at accurate without relying on application code
-- ---------------------------------------------------------------------------
create or replace function public.set_last_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.last_updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_bounty_programs_last_updated_at on public.bounty_programs;
create trigger trg_bounty_programs_last_updated_at
  before update on public.bounty_programs
  for each row
  when (old.raw_content is distinct from new.raw_content)
  execute function public.set_last_updated_at();

-- ---------------------------------------------------------------------------
-- Access control: n8n talks to this database directly as the `postgres`
-- superuser (see README), so these grants only matter if you later expose
-- data through PostgREST/Studio with the anon/authenticated roles. Default
-- posture is "no anonymous access" — everything goes through service_role.
-- ---------------------------------------------------------------------------
alter table public.repos enable row level security;
alter table public.bounty_programs enable row level security;
alter table public.bounty_reward_tiers enable row level security;
alter table public.bounty_program_history enable row level security;
alter table public.scan_runs enable row level security;

grant usage on schema public to service_role, authenticated, anon;

grant select, insert, update, delete on
  public.repos,
  public.bounty_programs,
  public.bounty_reward_tiers,
  public.bounty_program_history,
  public.scan_runs
to service_role;

grant select, usage on all sequences in schema public to service_role;

drop policy if exists service_role_all on public.repos;
create policy service_role_all on public.repos
  for all to service_role using (true) with check (true);

drop policy if exists service_role_all on public.bounty_programs;
create policy service_role_all on public.bounty_programs
  for all to service_role using (true) with check (true);

drop policy if exists service_role_all on public.bounty_reward_tiers;
create policy service_role_all on public.bounty_reward_tiers
  for all to service_role using (true) with check (true);

drop policy if exists service_role_all on public.bounty_program_history;
create policy service_role_all on public.bounty_program_history
  for all to service_role using (true) with check (true);

drop policy if exists service_role_all on public.scan_runs;
create policy service_role_all on public.scan_runs
  for all to service_role using (true) with check (true);

-- No policies are granted to anon/authenticated, so PostgREST's default
-- roles see zero rows unless you deliberately add policies for them later.
