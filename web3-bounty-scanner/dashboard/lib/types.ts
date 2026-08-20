export type RepoStatus = "active" | "inactive" | "removed";

export type Platform =
  | "immunefi"
  | "code4rena"
  | "sherlock"
  | "cantina"
  | "hackenproof"
  | "hats_finance"
  | "native"
  | "unknown";

export type ParsedBy = "llm" | "regex" | "manual";

export interface Repo {
  id: string;
  github_id: string;
  full_name: string;
  html_url: string;
  description: string | null;
  primary_language: string | null;
  topics: string[];
  stargazers_count: number;
  is_archived: boolean;
  is_fork: boolean;
  status: RepoStatus;
  discovery_source: string | null;
  discovered_at: string;
  last_scanned_at: string | null;
  last_checked_at: string | null;
  notes: string | null;
}

export interface RewardTier {
  id: string;
  severity: string;
  reward_min: number | null;
  reward_max: number | null;
  currency: string | null;
  notes: string | null;
}

export interface BountyProgramListItem {
  id: string;
  repo_id: string;
  platform: Platform;
  program_url: string | null;
  source_file_path: string | null;
  title: string | null;
  summary: string | null;
  scope_summary: string | null;
  contact: string | null;
  currency: string | null;
  min_reward_usd: number | null;
  max_reward_usd: number | null;
  kyc_required: boolean | null;
  is_active: boolean;
  parsed_by: ParsedBy;
  parse_confidence: number | null;
  needs_review: boolean;
  first_seen_at: string;
  last_verified_at: string;
  last_updated_at: string;
  repo_full_name: string;
  repo_html_url: string;
  repo_stargazers_count: number;
  repo_primary_language: string | null;
  repo_topics: string[];
  repo_status: RepoStatus;
  reward_tiers: RewardTier[];
}

export interface ProgramHistoryEntry {
  id: string;
  changed_at: string;
  previous_hash: string | null;
  new_hash: string | null;
  diff_summary: string | null;
}

export interface BountyProgramDetail extends BountyProgramListItem {
  raw_content: string | null;
  source_content_hash: string | null;
  history: ProgramHistoryEntry[];
}

export type ScanRunType = "incremental" | "master_rescan";
export type ScanRunStatus = "running" | "success" | "failed";

export interface ScanRun {
  id: string;
  run_type: ScanRunType;
  started_at: string;
  finished_at: string | null;
  repos_discovered: number;
  repos_updated: number;
  errors: unknown[];
  status: ScanRunStatus;
}

export interface DashboardStats {
  totalPrograms: number;
  totalRepos: number;
  needsReviewCount: number;
  activeCount: number;
  lastScanRun: ScanRun | null;
}
