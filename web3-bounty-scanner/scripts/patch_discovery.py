#!/usr/bin/env python3
"""Patch the bounty-scanner workflow JSON in place."""
import copy
import json
import uuid
from pathlib import Path

PATH = Path("/home/chillyo/Coding/n8n/web3-bounty-scanner/workflows/web3-bounty-scanner.json")
d = json.loads(PATH.read_text())
by = {n["name"]: n for n in d["nodes"]}
conns = d["connections"]


def node(name):
    return by[name]


def add_node(obj):
    d["nodes"].append(obj)
    by[obj["name"]] = obj


BUILD_QUERIES = r'''
// Discovery query matrix. Bounty-first: scan GitHub for bug bounties, then
// the prefilter + Text Classifier keep only web3 programs with an *active* bounty.
//
// Two native HTTP nodes consume these items:
//   search_kind = repositories -> GitHub Repo Search
//   search_kind = code         -> GitHub Code Search (SECURITY.md etc.)
//
// Repo search: 30 req/min, full repo objects (topics/stars/language).
// Code search: 10 req/min, sees file contents that never appear in the README.

const STAR_SHARDS_WIDE = ['stars:>=500', 'stars:100..499', 'stars:20..99', 'stars:1..19'];
const STAR_SHARDS_NARROW = ['stars:>=50', 'stars:1..49'];

const PLATFORMS = [
  { needle: 'immunefi', name: 'immunefi' },
  { needle: 'code4rena', name: 'code4rena' },
  { needle: '"sherlock.xyz"', name: 'sherlock' },
  { needle: '"cantina.xyz"', name: 'cantina' },
  { needle: 'hackenproof', name: 'hackenproof' },
  { needle: '"hats.finance"', name: 'hats_finance' },
];

// Tight web3 topics used ONLY together with bounty wording — never as a
// topic-only sweep (that was matching security tooling / random web3 repos).
const WEB3_TOPICS = [
  'blockchain', 'crypto', 'cryptocurrency', 'eth', 'ethereum', 'evm',
  'solidity', 'smart-contracts', 'defi', 'web3', 'solana', 'bitcoin',
];

const queries = [];
const add = (kind, q, source) => {
  queries.push({
    search_kind: kind,
    q: `${q} fork:false archived:false`,
    discovery_source: source,
    bounty_evidenced: true,
  });
};

for (const p of PLATFORMS) {
  for (const shard of STAR_SHARDS_NARROW) {
    add('repositories', `${p.needle} in:readme ${shard}`, `platform:${p.name}`);
  }
}

for (const shard of STAR_SHARDS_WIDE) {
  add('repositories', `"bug bounty" in:readme ${shard}`, 'broad:bug-bounty-readme');
  add('repositories', `"bug bounty program" in:readme ${shard}`, 'broad:bug-bounty-program');
}

for (const shard of STAR_SHARDS_NARROW) {
  add('repositories', `"bug bounty" in:description ${shard}`, 'broad:bug-bounty-description');
  add('repositories', `topic:bug-bounty ${shard}`, 'broad:topic-bug-bounty');
  add('repositories', `"security bounty" in:readme ${shard}`, 'broad:security-bounty');
}

for (const t of WEB3_TOPICS) {
  add('repositories', `topic:${t} "bug bounty"`, `web3-bounty-topic:${t}`);
}

// File-content searches: catch programs documented only in SECURITY.md.
add('code', 'filename:SECURITY.md "bug bounty"', 'code:security-md-bug-bounty');
add('code', 'filename:SECURITY.md "bounty program"', 'code:security-md-bounty-program');
add('code', 'filename:SECURITY.md immunefi', 'code:security-md-immunefi');
add('code', 'path:.github/SECURITY.md "bug bounty"', 'code:github-security-md');

return queries.map((json) => ({ json }));
'''.strip()

NORMALIZE = r'''
// Flatten paginated GitHub search responses (repo search AND code search)
// into one item per repository. A rate-limited/rejected query comes back as
// a body with no `items` array; Split Out would abort the whole run on that.
const queryItems = $('Build GitHub Search Queries').all();

const queryForPage = (item) => {
  const pi = item.pairedItem;
  let idx = null;
  if (typeof pi === 'number') idx = pi;
  else if (pi && typeof pi.item === 'number') idx = pi.item;
  else if (Array.isArray(pi) && pi.length && pi[0] && typeof pi[0].item === 'number') idx = pi[0].item;
  return idx !== null && queryItems[idx] ? queryItems[idx].json : null;
};

const flattenRepo = (repo, query, extra) => {
  if (!repo || !repo.id) return null;
  return {
    json: {
      github_id: repo.id,
      full_name: repo.full_name,
      html_url: repo.html_url,
      description: repo.description || null,
      primary_language: repo.language || null,
      topics: Array.isArray(repo.topics) ? repo.topics : [],
      stargazers_count: repo.stargazers_count || 0,
      is_archived: !!repo.archived,
      is_fork: !!repo.fork,
      pushed_at: repo.pushed_at || null,
      discovery_source: (query && query.discovery_source) || 'unknown',
      bounty_evidenced: !query || query.bounty_evidenced !== false,
      matched_file_path: extra && extra.path ? extra.path : null,
    },
  };
};

const candidates = [];
let rateLimited = 0;
let failedPages = 0;

for (const item of $input.all()) {
  const body = item.json || {};
  const query = queryForPage(item) || {};
  if (!Array.isArray(body.items)) {
    if (/rate limit|abuse/i.test(String(body.message || ''))) rateLimited++;
    else failedPages++;
    continue;
  }
  for (const hit of body.items) {
    if (query.search_kind === 'code') {
      const row = flattenRepo(hit.repository, query, { path: hit.path || null });
      if (row) candidates.push(row);
    } else {
      const row = flattenRepo(hit, query, null);
      if (row) candidates.push(row);
    }
  }
}

console.log(`[search] ${queryItems.length} queries -> ${candidates.length} raw hits (${rateLimited} rate-limited pages, ${failedPages} other failed pages)`);

if (!candidates.length) {
  throw new Error(
    `GitHub search returned no repositories at all across ${queryItems.length} queries ` +
    `(${rateLimited} rate-limited pages, ${failedPages} other failed pages). ` +
    `Check the GitHub credential and the current search rate-limit budget.`
  );
}

return candidates;
'''.strip()

PREFILTER = r'''
// Deterministic screen before any LLM call. Drops big-vendor bounty programs
// (Microsoft, Cloudflare, …), bounty *lists*, AI/scanner tooling topics, and
// anything with no web3 signal. Everything that remains is reviewed by the
// Text Classifier — there is no per-run cap.

const WEB3_PATTERN = /(blockchain|cryptocurrenc|\bcrypto\b|web3|ethereum|\beth\b|solidity|smart[ -]?contract|\bdefi\b|\bdao\b|\bnft|\bevm\b|bitcoin|\bbtc\b|solana|polkadot|substrate|cosmos[ -]?sdk|tendermint|zero[ -]?knowledge|zk[ -]?(snark|stark|rollup|evm|vm)|rollup|layer[ -]?2|\bl2\b|cross[ -]?chain|on[ -]?chain|dapp|erc[ -]?(20|721|1155)|bep[ -]?20|uniswap|aave|chainlink|makerdao|starknet|arbitrum|optimism|avalanche|aptos|tron|\bxrp\b|monero|zcash|\bdex\b|\bamm\b|liquidity pool|tokenomics|stablecoin|mainnet|testnet|proof[ -]of[ -](work|stake)|multisig|merkle|decentraliz|hardhat|foundry|truffle|ethers\.js|web3\.js|metamask|wagmi|viem)/i;

const WEB3_LANGUAGES = new Set(['solidity', 'move', 'cairo', 'vyper', 'huff', 'clarity', 'michelson', 'ride', 'fe']);

const TOPIC_DENYLIST = new Set([
  'formal-verification', 'llm', 'llms', 'multi-agent', 'pre-audit', 'rag',
  'static-analysis', 'vulnerability-detection', 'machine-learning', 'deep-learning',
]);

const ORG_DENYLIST = new Set([
  'microsoft', 'google', 'googleapis', 'googlechrome', 'cloudflare', 'aws',
  'amazon', 'adobe', 'apple', 'facebook', 'meta', 'netflix', 'intel', 'nvidia',
  'oracle', 'ibm', 'sap', 'vmware', 'redhat', 'canonical', 'mozilla', 'gitlab',
  'github', 'atlassian', 'zendesk', 'shopify', 'stripe', 'twilio', 'cisco',
  'dell', 'samsung', 'huawei', 'alibaba', 'tencent', 'baidu', 'bytedance',
  'uber', 'airbnb', 'spotify', 'dropbox', 'slackhq', 'zoom', 'salesforce',
  'paypal', 'ebay', 'walmart', 'sony', 'disney', 'yahoo', 'linkedin',
  'twitter', 'tiktok', 'reddit', 'discord', 'wordpress', 'automattic',
  'drupal', 'joomla', 'magento', 'php', 'nodejs', 'denoland', 'python',
  'rust-lang', 'golang', 'openjdk', 'kubernetes', 'docker', 'hashicorp',
  'elastic', 'grafana', 'prometheus', 'apache', 'eclipse', 'jetbrains',
]);

const META_REPO_PATTERN = /(awesome|curated|list[ -]of|cheat[ -]?sheet|write[ -]?up|\bctf\b|interview|tutorial|course|roadmap|resources|methodology|payloads|recon|hunting|dorks)/i;

const knownRow = $('Get Known Repo IDs').first().json || {};
const knownList = Array.isArray(knownRow.known_ids)
  ? knownRow.known_ids
  : $('Get Known Repo IDs').all().map((i) => i.json && i.json.github_id);
const knownIds = new Set(knownList.filter((v) => v !== undefined && v !== null).map(String));

const scored = [];
const skipped = { known: 0, vendor: 0, meta: 0, denyTopic: 0, notWeb3: 0 };

for (const item of $input.all()) {
  const c = item.json || {};
  if (c.github_id === undefined || c.github_id === null) continue;
  if (knownIds.has(String(c.github_id))) { skipped.known++; continue; }

  const fullName = String(c.full_name || '');
  const owner = fullName.split('/')[0].toLowerCase();
  const name = fullName.split('/')[1] || '';
  const description = String(c.description || '');
  const topics = (c.topics || []).map((t) => String(t).toLowerCase());
  const language = String(c.primary_language || '').toLowerCase();

  if (ORG_DENYLIST.has(owner)) { skipped.vendor++; continue; }
  if (META_REPO_PATTERN.test(name) || META_REPO_PATTERN.test(description)) { skipped.meta++; continue; }

  const hasDenyTopic = topics.some((t) => TOPIC_DENYLIST.has(t));
  const hasWeb3Topic = topics.some((t) => WEB3_PATTERN.test(t));
  if (hasDenyTopic && !hasWeb3Topic) { skipped.denyTopic++; continue; }

  let score = 0;
  if (hasWeb3Topic) score += 4;
  if (WEB3_PATTERN.test(description)) score += 3;
  if (WEB3_PATTERN.test(fullName)) score += 2;
  if (WEB3_LANGUAGES.has(language)) score += 5;
  if (String(c.discovery_source || '').startsWith('platform:')) score += 6;
  if (c.bounty_evidenced) score += 1;

  if (score < 4) { skipped.notWeb3++; continue; }
  scored.push({ ...c, web3_score: score });
}

scored.sort((a, b) => {
  if (a.bounty_evidenced !== b.bounty_evidenced) return a.bounty_evidenced ? -1 : 1;
  if (b.web3_score !== a.web3_score) return b.web3_score - a.web3_score;
  return (b.stargazers_count || 0) - (a.stargazers_count || 0);
});

console.log(
  `[prefilter] ${$input.all().length} unique repos -> ${scored.length} queued for screening ` +
  `(skipped ${skipped.known} known, ${skipped.vendor} vendor, ${skipped.meta} list/writeup, ` +
  `${skipped.denyTopic} deny-topic, ${skipped.notWeb3} no web3 signal)`
);

return scored.map((json) => ({ json }));
'''.strip()

FETCH = r'''
// Fetch bounty docs only — no LLM. Screening/extraction are native AI nodes.
const item = $input.item.json;

const githubToken = $env.GITHUB_TOKEN;
if (!githubToken) {
  throw new Error('GITHUB_TOKEN env var is not set on the n8n container - see README.');
}

const BOUNTY_PATTERN = /(bug bounty|bounty program|security bounty|vulnerability reward|reward program|immunefi|code4rena|sherlock\.xyz|cantina\.xyz|hackenproof|hats\.finance|bugcrowd|hackerone)/i;

// Explicit "we do not currently have a bug bounty" (e.g. tock/tock). Checked
// even when the words "bug bounty" appear, so those repos never reach extract.
const NO_ACTIVE_BOUNTY = /(does\s+not|do\s+not|don't|dont|no longer)\s+(currently\s+)?(run|offer|have|operate)\s+(a\s+)?(paid\s+)?(bug\s+)?bounty|no\s+(current(ly)?\s+)?(paid\s+)?(bug\s+)?bounty(\s+program)?(\s+(at this time|currently|yet))?|bounty\s+program\s+(is\s+)?(closed|paused|ended|inactive|not available)|(not|n't)\s+(currently\s+)?(running|offering|accepting)\s+(a\s+)?bounty|we\s+do\s+not\s+currently\s+(run|have|offer)/i;

const getFileContent = async (fullName, path) => {
  try {
    const res = await this.helpers.httpRequest({
      method: 'GET',
      url: `https://api.github.com/repos/${fullName}/contents/${path}`,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${githubToken}`,
        'User-Agent': 'n8n-web3-bounty-scanner',
      },
      json: true,
    });
    if (res && res.content && res.encoding === 'base64') {
      return Buffer.from(res.content, 'base64').toString('utf8');
    }
  } catch (err) { /* 404 — try next path */ }
  return null;
};

const SECURITY_PATHS = [
  item.matched_file_path,
  'SECURITY.md',
  '.github/SECURITY.md',
  'docs/SECURITY.md',
  'SECURITY.markdown',
].filter(Boolean);

let securityDoc = null;
let securityPath = null;
for (const path of [...new Set(SECURITY_PATHS)]) {
  const content = await getFileContent(item.full_name, path);
  if (content) { securityDoc = content; securityPath = path; break; }
}

const readmeDoc = await getFileContent(item.full_name, 'README.md');

const parts = [];
if (securityDoc && BOUNTY_PATTERN.test(securityDoc)) parts.push({ path: securityPath, content: securityDoc });
if (readmeDoc && BOUNTY_PATTERN.test(readmeDoc)) parts.push({ path: 'README.md', content: readmeDoc });

let sourceFilePath = null;
let rawContent = null;
if (parts.length) {
  sourceFilePath = parts.map((p) => p.path).join(' + ');
  rawContent = parts.map((p) => `--- ${p.path} ---\n${p.content.slice(0, 9000)}`).join('\n\n');
} else if (securityDoc) {
  sourceFilePath = securityPath;
  rawContent = securityDoc;
} else if (readmeDoc) {
  sourceFilePath = 'README.md';
  rawContent = readmeDoc;
}

const mentionsBounty = !!rawContent && BOUNTY_PATTERN.test(rawContent);
const explicitNoBounty = !!rawContent && NO_ACTIVE_BOUNTY.test(rawContent);
const hasBountyDoc = mentionsBounty && !explicitNoBounty;

const crypto = require('crypto');

let screen_reason = null;
if (!rawContent) screen_reason = 'No SECURITY.md or README.md could be fetched';
else if (explicitNoBounty) screen_reason = 'Document explicitly says there is no current bug bounty';
else if (!mentionsBounty) screen_reason = 'No bug-bounty wording in SECURITY.md or README.md';

return {
  json: {
    ...item,
    source_file_path: sourceFilePath,
    raw_content: rawContent,
    source_content_hash: rawContent ? crypto.createHash('sha256').update(rawContent).digest('hex') : null,
    doc_excerpt: rawContent ? rawContent.slice(0, 5000) : '',
    has_bounty_doc: hasBountyDoc,
    screen_reason,
  },
};
'''.strip()

TIER_SQL = r'''
const sqlLit = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (Array.isArray(v)) {
    return `ARRAY[${v.map((x) => sqlLit(String(x))).join(',')}]::text[]`;
  }
  return `'${String(v).replace(/'/g, "''")}'`;
};

const bountyProgramId = $json.bounty_program_id;
const rawTiers = $json.tiers || ($json.tier ? [$json.tier] : []);
const tiers = (Array.isArray(rawTiers) ? rawTiers : []).filter(
  (t) => t && (t.severity || t.reward_min != null || t.reward_max != null)
);

// Always return one row so an empty tier list cannot stall the workflow
// the way Split Out does on an empty array.
if (!bountyProgramId || !tiers.length) {
  return { json: { sql: 'SELECT 0 AS inserted_tiers;' } };
}

const values = tiers.map((t) =>
  `(${sqlLit(bountyProgramId)}, ${sqlLit(t.severity || 'unspecified')}, ${sqlLit(t.reward_min != null ? t.reward_min : null)}, ${sqlLit(t.reward_max != null ? t.reward_max : null)}, ${sqlLit(t.currency || 'USD')}, ${sqlLit(t.notes != null ? t.notes : null)})`
).join(',\n');

const sql = `INSERT INTO bounty_reward_tiers (bounty_program_id, severity, reward_min, reward_max, currency, notes)
VALUES ${values}
RETURNING id;`;

return { json: { sql } };
'''.strip()

# --- patch existing nodes ---
node("Get Known Repo IDs")["parameters"]["query"] = (
    "SELECT COALESCE(json_agg(github_id), '[]'::json) AS known_ids FROM repos;"
)

node("Build GitHub Search Queries")["parameters"]["jsCode"] = BUILD_QUERIES
node("Normalize Search Results")["parameters"]["jsCode"] = NORMALIZE
node("Prefilter Web3 Candidates")["parameters"]["jsCode"] = PREFILTER
node("Fetch Bounty Docs")["parameters"]["jsCode"] = FETCH

node("Screen Repo")["parameters"]["categories"]["categories"] = [
    {
        "category": "active_bounty",
        "description": (
            "A blockchain / cryptocurrency / smart-contract / web3 project whose document "
            "describes a bug bounty that is CURRENTLY available for THIS project "
            "(Immunefi, Code4rena, Sherlock, Cantina, HackenProof, Hats Finance, or a "
            "self-run paid program). Do not pick this if the text says there is no bounty "
            "at this time, it is planned/coming soon, or it only links to someone else's program."
        ),
    },
    {
        "category": "no_bounty",
        "description": (
            "A web3 project, but there is no currently available bounty. Includes responsible "
            "disclosure only, 'we do not currently have a bug bounty', planned/coming soon, "
            "ended/paused programs, and passing mentions of the words bug bounty."
        ),
    },
    {
        "category": "not_web3",
        "description": (
            "Not a blockchain/crypto/web3 project, even if it has a bounty. Includes "
            "Microsoft, Google, Cloudflare, Amazon, Docker, general web frameworks, "
            "machine-learning / LLM / RAG / multi-agent tooling, static-analysis and "
            "vulnerability-detection scanners, formal-verification tooling, and awesome-lists."
        ),
    },
]
node("Screen Repo")["parameters"]["options"]["batching"] = {
    "batchSize": 1,
    "delayBetweenBatches": 0,
}

extract = node("Extract Bounty Details")
extract["parameters"].setdefault("options", {})["batching"] = {
    "batchSize": 1,
    "delayBetweenBatches": 0,
}

node("Build Reward Tier SQL")["parameters"]["jsCode"] = TIER_SQL
node("Build Reward Tier SQL (Rescan)")["parameters"]["jsCode"] = TIER_SQL
node("Split Out Reward Tiers")["disabled"] = True
node("Split Out New Reward Tiers")["disabled"] = True

node("Setup Notes")["parameters"]["content"] = """## Setup checklist

1. Start the Supabase stack in `web3-bounty-scanner/` (`sh scripts/generate-keys.sh` then `docker compose up -d`).
2. Postgres credential **Supabase Bounty DB** → `host.docker.internal:5432` (see README).
3. GitHub credential **GitHub - Bounty Scanner** (PAT, no special scopes) on the HTTP Request search nodes. Also set `GITHUB_TOKEN` in the root `.env` — Code nodes still read it via `$env.GITHUB_TOKEN`.
4. Ollama credential **Ollama account** pointing at `http://172.18.0.1:11434` (the `ollama-proxy`). Model follows `$env.N8N_INSTANCE_AI_MODEL`.
5. `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` on the n8n service (already in `compose.yml`). Recreate the container after changing env.
6. Discovery: bounty-first GitHub search (repo + SECURITY.md code search) → cheap web3/vendor filter → **Text Classifier reviews every remaining repo** → Information Extractor → insert. Repos that say they have no bounty (e.g. tock/tock) are stored as `status=rejected` and skipped next run.
7. Use **Run Discovery Now** or **Run Master Rescan Now** to test."""

# --- new nodes ---
gh_cred = node("GitHub Repo Search")["credentials"]

add_node({
    "id": str(uuid.uuid4()),
    "name": "Run Discovery Now",
    "type": "n8n-nodes-base.manualTrigger",
    "typeVersion": 1,
    "position": [-40, -260],
    "parameters": {},
})

add_node({
    "id": str(uuid.uuid4()),
    "name": "Search Kind",
    "type": "n8n-nodes-base.switch",
    "typeVersion": 3.2,
    "position": [540, -420],
    "parameters": {
        "rules": {
            "values": [
                {
                    "outputKey": "code",
                    "conditions": {
                        "options": {
                            "caseSensitive": True,
                            "leftValue": "",
                            "typeValidation": "strict",
                            "version": 2,
                        },
                        "conditions": [
                            {
                                "id": str(uuid.uuid4()),
                                "leftValue": "={{ $json.search_kind }}",
                                "rightValue": "code",
                                "operator": {"type": "string", "operation": "equals"},
                            }
                        ],
                        "combinator": "and",
                    },
                }
            ]
        },
        "options": {
            "fallbackOutput": "extra",
            "renameFallbackOutput": "repositories",
        },
    },
})

code_search = copy.deepcopy(node("GitHub Repo Search"))
code_search["id"] = str(uuid.uuid4())
code_search["name"] = "GitHub Code Search"
code_search["position"] = [760, -260]
code_search["parameters"]["url"] = "https://api.github.com/search/code"
code_search["parameters"]["options"]["batching"]["batch"]["batchInterval"] = 6500
code_search["parameters"]["options"]["pagination"]["pagination"]["requestInterval"] = 6500
code_search["parameters"]["options"]["pagination"]["pagination"]["maxRequests"] = 2
code_search["credentials"] = gh_cred
add_node(code_search)

add_node({
    "id": str(uuid.uuid4()),
    "name": "Merge Search Hits",
    "type": "n8n-nodes-base.merge",
    "typeVersion": 3.2,
    "position": [960, -420],
    "parameters": {"mode": "append", "numberInputs": 2},
})

# --- rewire ---
conns["Run Discovery Now"] = {
    "main": [[{"node": "Get Known Repo IDs", "type": "main", "index": 0}]]
}
conns["Build GitHub Search Queries"] = {
    "main": [[{"node": "Search Kind", "type": "main", "index": 0}]]
}
conns["Search Kind"] = {
    "main": [
        [{"node": "GitHub Code Search", "type": "main", "index": 0}],
        [{"node": "GitHub Repo Search", "type": "main", "index": 0}],
    ]
}
conns["GitHub Repo Search"] = {
    "main": [[{"node": "Merge Search Hits", "type": "main", "index": 0}]]
}
conns["GitHub Code Search"] = {
    "main": [[{"node": "Merge Search Hits", "type": "main", "index": 1}]]
}
conns["Merge Search Hits"] = {
    "main": [[{"node": "Normalize Search Results", "type": "main", "index": 0}]]
}

# Skip Split Out: Prepare -> Build Reward Tier SQL directly
conns["Prepare Reward Tiers"] = {
    "main": [[{"node": "Build Reward Tier SQL", "type": "main", "index": 0}]]
}
conns["Prepare New Reward Tiers"] = {
    "main": [[{"node": "Build Reward Tier SQL (Rescan)", "type": "main", "index": 0}]]
}

PATH.write_text(json.dumps(d, indent=2) + "\n")
print("nodes", len(d["nodes"]))
print("ok")
