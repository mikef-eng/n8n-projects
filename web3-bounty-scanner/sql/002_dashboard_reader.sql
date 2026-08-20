-- Web3 Bug Bounty Scanner - read-only dashboard role
--
-- Mounted into the supabase-db container at
-- /docker-entrypoint-initdb.d/init-scripts/101-dashboard-reader.sql, so it
-- runs automatically (after 100-bounty-schema.sql) the first time the `db`
-- volume is initialized. To re-run manually against a running container:
--   docker compose exec -T db psql -U postgres -d postgres < sql/002_dashboard_reader.sql
--
-- RLS is enabled on every table in 001_init_schema.sql with a policy that
-- only grants `service_role` access, so a plain GRANT SELECT is not enough -
-- this role also needs its own SELECT-only RLS policy on each table.

\set dashpass `echo "$DASHBOARD_DB_PASSWORD"`

-- psql's `:'var'` interpolation isn't reliable inside a dollar-quoted
-- do-block, so use plain top-level statements (same approach as
-- volumes/db/roles.sql) rather than an `if exists` guard.
drop role if exists dashboard_reader;
create role dashboard_reader with login password :'dashpass';

grant usage on schema public to dashboard_reader;

grant select on
  public.repos,
  public.bounty_programs,
  public.bounty_reward_tiers,
  public.bounty_program_history,
  public.scan_runs
to dashboard_reader;

drop policy if exists dashboard_reader_select on public.repos;
create policy dashboard_reader_select on public.repos
  for select to dashboard_reader using (true);

drop policy if exists dashboard_reader_select on public.bounty_programs;
create policy dashboard_reader_select on public.bounty_programs
  for select to dashboard_reader using (true);

drop policy if exists dashboard_reader_select on public.bounty_reward_tiers;
create policy dashboard_reader_select on public.bounty_reward_tiers
  for select to dashboard_reader using (true);

drop policy if exists dashboard_reader_select on public.bounty_program_history;
create policy dashboard_reader_select on public.bounty_program_history
  for select to dashboard_reader using (true);

drop policy if exists dashboard_reader_select on public.scan_runs;
create policy dashboard_reader_select on public.scan_runs
  for select to dashboard_reader using (true);
