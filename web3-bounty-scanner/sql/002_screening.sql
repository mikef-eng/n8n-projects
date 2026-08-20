-- Web3 Bug Bounty Scanner - screening / rejection support
--
-- The discovery workflow now screens every candidate repository before writing
-- it in as a bounty program. Repos that fail screening (not a web3 project, no
-- bounty offered, "bounty coming soon", someone else's program) are recorded
-- with status='rejected' rather than dropped, so the next incremental run skips
-- them instead of paying for the same document fetch and LLM screen again.
--
-- Apply to a running container with:
--   docker compose exec -T db psql -U postgres -d postgres < sql/002_screening.sql

alter table public.repos
  drop constraint if exists repos_status_check;

alter table public.repos
  add constraint repos_status_check
  check (status in ('active', 'inactive', 'removed', 'rejected'));

-- Why the repo was rejected, prefixed with the screening category, e.g.
-- "not_web3: Not a blockchain / crypto / web3 project".
alter table public.repos
  add column if not exists rejection_reason text;

-- When the repo last went through the screening gate, whatever the outcome.
alter table public.repos
  add column if not exists screened_at timestamptz;

create index if not exists idx_repos_rejected
  on public.repos (screened_at)
  where status = 'rejected';

-- Convenience view: only repos that survived screening and have a program.
create or replace view public.active_bounty_programs as
select
  r.full_name,
  r.html_url,
  r.primary_language,
  r.stargazers_count,
  r.topics,
  r.discovery_source,
  p.platform,
  p.program_url,
  p.title,
  p.summary,
  p.min_reward_usd,
  p.max_reward_usd,
  p.currency,
  p.kyc_required,
  p.parse_confidence,
  p.needs_review,
  p.source_file_path,
  p.last_verified_at,
  (
    select count(*)
    from public.bounty_reward_tiers t
    where t.bounty_program_id = p.id
  ) as reward_tier_count
from public.repos r
join public.bounty_programs p on p.repo_id = r.id
where r.status = 'active'
  and p.is_active
order by p.max_reward_usd desc nulls last, r.stargazers_count desc;
