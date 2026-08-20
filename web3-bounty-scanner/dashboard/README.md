# Web3 Bounty Scanner Dashboard

A Next.js + Tailwind dashboard for browsing, sorting, and filtering the
bounty programs, repos, and scan runs cataloged by the
[Web3 Bug Bounty Scanner](../README.md) n8n workflow.

See the [parent README's "Run the dashboard" section](../README.md#4-run-the-dashboard)
for how this fits into the overall stack (Docker service, the read-only
`dashboard_reader` Postgres role, ports).

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + [shadcn/ui](https://ui.shadcn.com) components
- [TanStack Table](https://tanstack.com/table) for client-side sorting/filtering/pagination
- [`postgres`](https://github.com/porsager/postgres) for read-only queries against the scanner's Postgres tables
- [Recharts](https://recharts.org) for the small scan-history chart

## Local development

```bash
cp .env.example .env.local   # fill in DATABASE_URL, see the file's comments
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Structure

- `app/` - pages: Bounty Programs (`/`), program detail (`/programs/[id]`), Repos (`/repos`), Scan Runs (`/scan-runs`)
- `components/` - `*-table.tsx` (client components wiring up TanStack Table + filter toolbars), `components/columns/` (column defs), `components/data-table/` (shared table/pagination/column-toggle pieces), `components/ui/` (shadcn primitives)
- `lib/` - `db.ts` (lazy Postgres client), `queries.ts` (typed queries), `types.ts`, `format.ts`

All list pages are fully server-rendered on demand (`export const dynamic = "force-dynamic"`) and fetch their full, capped result set once per request; sorting/filtering/pagination then happen entirely client-side.
