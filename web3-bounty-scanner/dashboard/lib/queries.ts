import { getSql, type Sql } from "./db";
import type {
  BountyProgramDetail,
  BountyProgramListItem,
  DashboardStats,
  ProgramHistoryEntry,
  Repo,
  ScanRun,
} from "./types";

// Self-hosted scanner - expected to hold hundreds to low-thousands of rows,
// not millions. List pages fetch the full (capped) result set once and do
// sorting/filtering/pagination client-side, so these limits just guard
// against an unbounded page if the dataset grows far beyond expectations.
const PROGRAM_LIST_LIMIT = 5000;
const REPO_LIST_LIMIT = 5000;
const SCAN_RUN_LIMIT = 500;

function rewardTiersFragment(sql: Sql) {
  return sql`
    coalesce(
      (
        select json_agg(
          json_build_object(
            'id', t.id,
            'severity', t.severity,
            'reward_min', t.reward_min::float8,
            'reward_max', t.reward_max::float8,
            'currency', t.currency,
            'notes', t.notes
          )
          order by t.reward_max desc nulls last, t.severity
        )
        from public.bounty_reward_tiers t
        where t.bounty_program_id = bp.id
      ),
      '[]'::json
    )
  `;
}

export async function getBountyPrograms(): Promise<BountyProgramListItem[]> {
  const sql = getSql();
  const rows = await sql<BountyProgramListItem[]>`
    select
      bp.id,
      bp.repo_id,
      bp.platform,
      bp.program_url,
      bp.source_file_path,
      bp.title,
      bp.summary,
      bp.scope_summary,
      bp.contact,
      bp.currency,
      bp.min_reward_usd::float8 as min_reward_usd,
      bp.max_reward_usd::float8 as max_reward_usd,
      bp.kyc_required,
      bp.is_active,
      bp.parsed_by,
      bp.parse_confidence::float8 as parse_confidence,
      bp.needs_review,
      bp.first_seen_at,
      bp.last_verified_at,
      bp.last_updated_at,
      r.full_name as repo_full_name,
      r.html_url as repo_html_url,
      r.stargazers_count as repo_stargazers_count,
      r.primary_language as repo_primary_language,
      r.topics as repo_topics,
      r.status as repo_status,
      ${rewardTiersFragment(sql)} as reward_tiers
    from public.bounty_programs bp
    join public.repos r on r.id = bp.repo_id
    order by bp.last_updated_at desc
    limit ${PROGRAM_LIST_LIMIT}
  `;
  return rows;
}

export async function getBountyProgramById(
  id: string
): Promise<BountyProgramDetail | null> {
  const sql = getSql();
  const rows = await sql<BountyProgramDetail[]>`
    select
      bp.id,
      bp.repo_id,
      bp.platform,
      bp.program_url,
      bp.source_file_path,
      bp.source_content_hash,
      bp.title,
      bp.summary,
      bp.scope_summary,
      bp.contact,
      bp.currency,
      bp.min_reward_usd::float8 as min_reward_usd,
      bp.max_reward_usd::float8 as max_reward_usd,
      bp.kyc_required,
      bp.is_active,
      bp.parsed_by,
      bp.parse_confidence::float8 as parse_confidence,
      bp.needs_review,
      bp.raw_content,
      bp.first_seen_at,
      bp.last_verified_at,
      bp.last_updated_at,
      r.full_name as repo_full_name,
      r.html_url as repo_html_url,
      r.stargazers_count as repo_stargazers_count,
      r.primary_language as repo_primary_language,
      r.topics as repo_topics,
      r.status as repo_status,
      ${rewardTiersFragment(sql)} as reward_tiers
    from public.bounty_programs bp
    join public.repos r on r.id = bp.repo_id
    where bp.id = ${id}
    limit 1
  `;

  const program = rows[0];
  if (!program) return null;

  const history = await sql<ProgramHistoryEntry[]>`
    select id, changed_at, previous_hash, new_hash, diff_summary
    from public.bounty_program_history
    where bounty_program_id = ${id}
    order by changed_at desc
  `;

  return { ...program, history };
}

export async function getRepos(): Promise<Repo[]> {
  const sql = getSql();
  const rows = await sql<Repo[]>`
    select
      id,
      github_id::text as github_id,
      full_name,
      html_url,
      description,
      primary_language,
      topics,
      stargazers_count,
      is_archived,
      is_fork,
      status,
      discovery_source,
      discovered_at,
      last_scanned_at,
      last_checked_at,
      notes
    from public.repos
    order by discovered_at desc
    limit ${REPO_LIST_LIMIT}
  `;
  return rows;
}

export async function getScanRuns(): Promise<ScanRun[]> {
  const sql = getSql();
  const rows = await sql<ScanRun[]>`
    select
      id,
      run_type,
      started_at,
      finished_at,
      repos_discovered,
      repos_updated,
      errors,
      status
    from public.scan_runs
    order by started_at desc
    limit ${SCAN_RUN_LIMIT}
  `;
  return rows;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const sql = getSql();
  const [counts] = await sql<
    {
      total_programs: string;
      needs_review_count: string;
      active_count: string;
      total_repos: string;
    }[]
  >`
    select
      (select count(*) from public.bounty_programs) as total_programs,
      (select count(*) from public.bounty_programs where needs_review) as needs_review_count,
      (select count(*) from public.bounty_programs where is_active) as active_count,
      (select count(*) from public.repos) as total_repos
  `;

  const [lastScanRun] = await sql<ScanRun[]>`
    select id, run_type, started_at, finished_at, repos_discovered, repos_updated, errors, status
    from public.scan_runs
    order by started_at desc
    limit 1
  `;

  return {
    totalPrograms: Number(counts.total_programs),
    totalRepos: Number(counts.total_repos),
    needsReviewCount: Number(counts.needs_review_count),
    activeCount: Number(counts.active_count),
    lastScanRun: lastScanRun ?? null,
  };
}
