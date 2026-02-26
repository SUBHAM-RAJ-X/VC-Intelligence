# VC Intelligence Interface

Next.js 14 app for sourcing and researching companies with:
- searchable/filterable companies table
- company profile enrichment via `/api/enrich`
- lists management and export
- saved searches
- local persistence for notes, lists, and enrichment results

![Workflow](./docs/workflow-placeholder.svg)

## Tech stack
- Next.js 14 (App Router)
- React 18 + TypeScript
- Server route handlers for enrichment and LLM extraction
- Browser `localStorage` for client persistence

## Local setup
1. Install dependencies:
```bash
npm install
```

2. Create env file:
```bash
cp .env.example .env.local
```

3. Fill required environment variables in `.env.local`:
- `FIRECRAWL_API_KEY` (required for scraping)
- `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` (optional but recommended for richer extraction)

Optional:
- `FIRECRAWL_API_URL`
- `OPENAI_MODEL`
- `ANTHROPIC_MODEL`
- `ENRICH_CACHE_TTL_MS`

4. Run dev server:
```bash
npm run dev
```

Open `http://localhost:3000`.

## Keyboard shortcuts
- `/` focuses companies search input
- `Esc` closes open modals/dropdowns (bulk actions, list picker)

## Core flows
- Companies: search, faceted filters, sortable table, pagination, bulk select
- Bulk actions: add selected companies to list, export selected to CSV/JSON
- Company profile: enrich, refresh enrichment, signals cards, source links/timestamps
- Lists: create/delete lists, preview companies, export list CSV/JSON
- Saved: auto-saved search history with rerun links

## Error and loading behavior
- Route loading UIs:
  - `/companies/loading.tsx`
  - `/companies/[id]/loading.tsx`
  - `/lists/loading.tsx`
  - `/saved/loading.tsx`
- Error boundaries:
  - `app/error.tsx`
  - `app/companies/error.tsx`
- Toast notifications for actions and failures

## Deployment to Vercel
1. Push this repo to GitHub/GitLab/Bitbucket.
2. In Vercel, create a new project from the repo.
3. Set environment variables in Vercel Project Settings:
   - `FIRECRAWL_API_KEY`
   - `OPENAI_API_KEY` and/or `ANTHROPIC_API_KEY`
   - optional overrides from `.env.example`
4. Deploy.

## Verify `/api/enrich` in production
After deployment, run:
```bash
curl -X POST "https://<your-vercel-domain>/api/enrich" \
  -H "Content-Type: application/json" \
  -d '{"companyId":"cmp-001","companyName":"HelioGrid","url":"https://heliogrid.io"}'
```

Expected:
- HTTP `200` with fields:
  - `pages` (raw scraped content)
  - `insights` (summary, bullets, keywords, derived signals)
  - `sources` (URL + timestamp)
- HTTP `429` if rate limit hit (max once every 30s/company)

## Manual full-flow test checklist
1. Open `/companies`.
2. Search for a company and apply at least one filter.
3. Open a company profile.
4. Click `Enrich` and confirm signals render with sources.
5. Save company to a list.
6. Go to `/lists`, confirm company count increased.
7. Export list CSV and JSON.
8. Go to `/saved`, rerun a saved search.

## Notes
- Lists, notes, saved searches, and enrichment cache are stored in browser localStorage.
- Server enrichment cache/rate limiting is in-memory per server instance.
