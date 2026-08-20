# Web3 Bug Bounty Scanner

An n8n workflow that scans GitHub for web3 projects with active bug bounty
programs, extracts the reward/severity details with a local LLM, and
catalogs everything in a self-hosted Supabase (Postgres) database - almost
entirely contained in this subdirectory. The only root-level changes needed
are a `GITHUB_TOKEN` env var and unblocking Code-node env access on the
`n8n` service (see [step 2](#2-add-credentials--secrets)), both required
because n8n Code nodes can't use the Credentials system.

## What's in here

```
web3-bounty-scanner/
├── docker-compose.yml     # minimal self-hosted Supabase: db + PostgREST + postgres-meta + Studio + dashboard
├── .env.example           # copy to .env and fill in (or run scripts/generate-keys.sh)
├── scripts/
│   └── generate-keys.sh   # generates POSTGRES_PASSWORD / JWT_SECRET / ANON_KEY / SERVICE_ROLE_KEY / PG_META_CRYPTO_KEY / DASHBOARD_DB_PASSWORD
├── sql/
│   ├── 001_init_schema.sql      # bounty-tracking schema (auto-applied on first db boot)
│   └── 002_dashboard_reader.sql # read-only `dashboard_reader` role + RLS policies for the dashboard (auto-applied on first db boot)
├── volumes/db/            # roles.sql / jwt.sql init scripts, adapted from upstream Supabase
├── dashboard/             # Next.js + Tailwind dashboard for browsing/sorting/filtering the catalog (see step 4)
└── workflows/
    └── web3-bounty-scanner.json  # the n8n workflow itself
```

## 1. Start the Supabase stack

This is a deliberately trimmed-down self-hosted Supabase: just Postgres +
PostgREST + postgres-meta + Studio (no Auth/Storage/Realtime/Edge
Functions/API gateway - this instance only needs to store and browse
structured bounty data).

```bash
cd web3-bounty-scanner
sh scripts/generate-keys.sh   # creates .env from .env.example and fills in real secrets
docker compose up -d
docker compose ps             # wait until all 4 services are healthy
```

Everything binds to `127.0.0.1` only:

| Service  | URL                          | Purpose |
|----------|-------------------------------|---------|
| Studio   | http://localhost:3010         | Browse/query tables in a UI |
| PostgREST| http://localhost:3001          | REST API over Postgres (optional, not used by the workflow itself) |
| Postgres | localhost:5432                 | Direct DB connection - this is what n8n uses |

The schema in [`sql/001_init_schema.sql`](sql/001_init_schema.sql) and the
read-only dashboard role in
[`sql/002_dashboard_reader.sql`](sql/002_dashboard_reader.sql) are applied
automatically the first time the `db` volume is created. If you already had
this stack running before either file existed (or before you pulled a change
to one of them), either `docker compose down -v` and start fresh (destroys
data) or apply the file manually against the running container:

```bash
docker compose exec -T db psql -U postgres -d postgres < sql/001_init_schema.sql
docker compose exec -T db psql -U postgres -d postgres < sql/002_dashboard_reader.sql
```

`002_dashboard_reader.sql` reads `DASHBOARD_DB_PASSWORD` from the `db`
container's own environment (the same `\set var` psql trick used by
`volumes/db/roles.sql`), so make sure `.env` has that variable set and the
`db` service has been recreated (`docker compose up -d db`) to pick it up
before applying it manually.

### Why n8n talks to Postgres directly instead of through PostgREST

The workflow uses n8n's native **Postgres** node (raw SQL) rather than the
Supabase/PostgREST API, because the pipeline needs `ON CONFLICT` upserts,
multi-table joins, and CTEs that are much simpler to express in plain SQL.
PostgREST + Studio are still running so you can browse the data or build
other integrations against them later.

### Reaching this stack from n8n

Since the n8n container at the repo root already has
`extra_hosts: host.docker.internal:host-gateway` configured (see
[`../compose.yml`](../compose.yml)), n8n can reach this stack at
`host.docker.internal:5432` with **no changes to the root compose file**.

## 2. Add credentials / secrets

1. **Postgres** credential, added inside n8n, named exactly
   `Supabase Bounty DB` (the workflow's Postgres nodes reference this name):
   - Host: `host.docker.internal`
   - Port: `5432` (or your `SUPABASE_DB_HOST_PORT` if you changed it)
   - Database: `postgres`
   - User: `postgres`
   - Password: your `POSTGRES_PASSWORD` from `.env`
   - SSL: disabled

2. **GitHub PAT**, used in two places:
   - An n8n **GitHub API** credential named `GitHub - Bounty Scanner` on the
     native HTTP Request search nodes (repo search + SECURITY.md code search).
   - The same token as `GITHUB_TOKEN` in the root `.env`, because Code nodes
     still fetch file contents via `$env.GITHUB_TOKEN` (Code cannot call
     `this.getCredentials()`). Recreate the n8n container after changing it.
     `N8N_BLOCK_ENV_ACCESS_IN_NODE: 'false'` is already set in `compose.yml`.

3. **Ollama** credential named `Ollama account`, base URL
   `http://172.18.0.1:11434` (the `ollama-proxy`). The Text Classifier and
   Information Extractor nodes use this; the model name follows
   `$env.N8N_INSTANCE_AI_MODEL`.

## 3. Import and wire up the workflow

1. In n8n: **Workflows → Import from File** → select
   [`workflows/web3-bounty-scanner.json`](workflows/web3-bounty-scanner.json).
2. Re-select credentials after import (n8n ignores foreign credential IDs):
   every **Postgres** node → `Supabase Bounty DB`; both GitHub HTTP Request
   nodes → `GitHub - Bounty Scanner`; **Ollama Chat Model** → `Ollama account`.
3. Run **Run Discovery Now** after a wipe to test the bounty-first
   search → classify → extract path. Use **Run Master Rescan Now** for the
   weekly update branch.

## 4. Run the dashboard

A Next.js + Tailwind dashboard (in [`dashboard/`](dashboard)) gives you a
sortable/filterable view of everything the workflow has cataloged, without
needing to write SQL in Studio. It's a separate `dashboard` service in
[`docker-compose.yml`](docker-compose.yml), already wired up alongside `db`:

```bash
docker compose up -d --build dashboard
```

Then open **http://localhost:3020** (or your `DASHBOARD_HOST_PORT`):

| Page | What it shows |
|------|----------------|
| **Bounty Programs** (`/`) | Every cataloged program joined with its repo and severity reward tiers - stat cards up top, then a table with search, platform/needs-review/active filters, a reward-range slider, sortable columns, and column visibility toggles. Click a row for the full detail view (scope, contact, raw `SECURITY.md` content, change history). |
| **Repos** (`/repos`) | Every discovered repo, whether or not it turned up a bounty program - search, status/language filters, sortable columns. |
| **Scan Runs** (`/scan-runs`) | The `scan_runs` observability log, with a small discovered/updated chart and a filterable table including any per-run errors. |

The dashboard connects to Postgres as the dedicated read-only
`dashboard_reader` role (see [`sql/002_dashboard_reader.sql`](sql/002_dashboard_reader.sql))
rather than the `postgres` superuser n8n uses, so it can only ever `SELECT`
from the 5 scanner tables. It fetches each page's full (capped) result set
server-side and does all sorting/filtering/pagination client-side - fine for
the hundreds-to-low-thousands of rows this scanner is expected to produce.

To run it outside Docker for local development instead:

```bash
cd dashboard
cp .env.example .env.local   # fill in DATABASE_URL, see the file's comments
npm install
npm run dev
```

## How it works

```mermaid
flowchart TD
    subgraph incremental [Trigger A: Daily Discovery]
        T1[Schedule / Run Discovery Now] --> KID[Postgres: known github_ids]
        KID --> Q[Build search queries]
        Q --> Kind{repo vs code}
        Kind -->|repositories| RepoHTTP[HTTP: GitHub repo search]
        Kind -->|code| CodeHTTP[HTTP: GitHub code search]
        RepoHTTP --> Merge[Merge hits]
        CodeHTTP --> Merge
        Merge --> Norm[Normalize + dedupe]
        Norm --> Pre[Prefilter: vendors, deny-topics, no web3]
        Pre --> Fetch[Fetch SECURITY.md / README]
        Fetch --> HasDoc{mentions an active bounty?}
        HasDoc -->|no| Rej[Insert repos status=rejected]
        HasDoc -->|yes| Screen[Text Classifier + Ollama]
        Screen -->|active_bounty| Ext[Information Extractor]
        Screen -->|not_web3 / no_bounty| Rej
        Ext --> InsRepo[Insert repo + program + tiers]
        Pre --> Log1[Log scan_runs]
    end

    subgraph rescan [Trigger B: Master Rescan]
        T2[Schedule: weekly] --> Active[Postgres: all active repos+programs]
        Manual[Manual trigger] --> Active
        Active --> Refetch[Code: re-fetch stored path + hash]
        Refetch --> Changed{hash changed?}
        Changed -->|yes| Update[Postgres: update program + replace tiers + history]
        Changed -->|no| Verify[Postgres: update last_verified_at]
        Update --> LastScan[Postgres: update repos.last_scanned_at]
        Verify --> LastScan
        Active --> Log2[Postgres: log scan_runs]
    end
```

- **Discovery** (`Daily: Discover New Repos` / `Run Discovery Now`) is
  bounty-first: native HTTP Request nodes search all of GitHub for bug
  bounties (sharded `"bug bounty" in:readme`, platform URLs, web3 topic +
  `"bug bounty"`, plus code search of `SECURITY.md`). Hits are merged,
  deduped, and cheap-filtered (Microsoft/Cloudflare/etc.,
  `formal-verification`/`llm`/`rag`/scanner topics without a web3 signal).
  Every remaining repo is reviewed: docs are fetched, explicit "no bounty"
  language is rejected without an LLM call, then n8n's Text Classifier
  (Ollama) labels `active_bounty` / `no_bounty` / `not_web3`. Only
  `active_bounty` goes to the Information Extractor and is inserted as a
  program. Rejected repos are stored as `repos.status = 'rejected'` so the
  next run skips them — they do not appear as bounty programs.
- Reward tiers are inserted in one SQL statement (empty list is a no-op
  `SELECT 0`), so a program with no parsed tiers no longer looks like the
  workflow stopped at Split Out.
- **Master Rescan** (`Weekly: Master Rescan`, plus a `Run Master Rescan Now`
  manual trigger for on-demand runs) re-fetches only *already-known* bounty
  programs, compares a sha256 hash of the file content, and only re-runs the
  LLM extraction + writes a `bounty_program_history` row when the content
  actually changed. Otherwise it just bumps `last_verified_at`.
- Every run logs a summary row to `scan_runs` (type, counts, status) for
  observability.

## Database schema

See [`sql/001_init_schema.sql`](sql/001_init_schema.sql) for full detail.

- **`repos`** - every GitHub repo found, new or known, with discovery
  metadata and scan timestamps.
- **`bounty_programs`** - one row per bounty-relevant source file found in a
  repo: platform, program URL, title/summary/scope, reward range, parse
  confidence, `needs_review` flag, and the full raw file content.
- **`bounty_reward_tiers`** - one row per severity tier (critical/high/
  medium/low/etc.) with its reward range.
- **`bounty_program_history`** - a change log written whenever a master
  rescan detects the source content changed.
- **`scan_runs`** - one row per workflow execution for observability.

RLS is enabled on every table with policies only for `service_role`; the
`anon`/`authenticated` roles (used by PostgREST) see zero rows by default.
The `dashboard_reader` role (see
[`sql/002_dashboard_reader.sql`](sql/002_dashboard_reader.sql)) is the one
exception - it has its own `SELECT`-only RLS policy on all 5 tables so the
dashboard in step 4 can read the catalog without using the `postgres`
superuser.

## Tuning

- Edit the `queries` array inside the `Search GitHub For Candidate Repos`
  Code node to add/remove search strategies.
- Edit the `model` string inside the Code nodes that call Ollama if you
  change `N8N_INSTANCE_AI_MODEL` in the root `.env`.
- Both schedules (daily discovery, weekly rescan) are plain Schedule Trigger
  nodes - change the interval directly in the node UI.

## TODO - not built yet, deliberately deferred

This workflow only **searches for and catalogs** bounty repos. Explicitly
out of scope for now:

- **Automate pulling/cloning** cataloged repos for local analysis.
- **Automate security scanning** of pulled code (SAST + dependency audit).
- **Honeypot defenses** before running anything from a pulled repo - this is
  the important one, since malicious npm packages / GitHub Actions in a
  "bounty" repo are a real attack vector against anyone who blindly clones
  and builds them:
  - Never run `npm install` / build / CI scripts on the host.
  - Do all cloning + dependency install + scanning inside the existing
    `sandbox-runner-1` Docker-in-Docker sandbox from the root `compose.yml`
    (it's already provisioned for exactly this kind of untrusted-code
    execution), with no network egress beyond package registries.
  - Statically diff `package.json` / lockfiles for typosquatting and
    unexpected install/postinstall scripts *before* allowing install.
  - Disable/ignore repo-provided GitHub Actions entirely.
  - Pin and checksum-verify dependencies.
  - Flag forks / renamed default branches / recently-transferred repos for
    manual review before any automated action.

This same list is also on a sticky note inside the workflow canvas itself.

## Known limitations / things to sanity-check after import

- This workflow JSON was authored and logic-tested (JS syntax + the actual
  SQL statements run against a live instance of this schema) outside the
  n8n UI, so double-check node parameters after import, especially the `If`
  node's condition and the Schedule Trigger cron settings, in case your n8n
  version's exact field names differ slightly.
- GitHub Search API rate limits (especially code search, ~30 req/min
  authenticated) apply. If you add many more queries, consider spacing out
  the daily run or batching.
- A repo with no bounty-relevant file found at all still gets a `repos` row
  (so it won't be re-searched every day) but no `bounty_programs` row.
