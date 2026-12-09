# Project Sun — Complete Project Information

## 1. What Project It Is

**Project Sun** (`project-sun`, Worker name `suraj`) is a full-stack personal website, developer portfolio, and lightweight content management system (CMS) built to run at the edge on **Cloudflare Workers** with **Cloudflare D1** (serverless SQLite).

It serves as a unified hub for:
- Showcasing software engineering and AI projects (including interactive project demos like `vneuron` and `autoreelstudio`).
- Publishing personal updates, posts, and curated links.
- Managing site-wide profile settings dynamically without redeploying.
- Receiving and managing contact/inquiry submissions.

---

## 2. Problem It Solves

Traditional personal portfolio sites often suffer from one of two extremes:
1. **Purely static sites**: Fast and cheap to host, but require code edits and redeploys for every minor update (adding a project, updating bio/skills, or managing contact inquiries).
2. **Heavy CMS / monolithic backends**: Require managing servers, databases, and hosting costs, often introducing unnecessary latency and operational overhead.

**Project Sun** bridges this gap by combining static-first edge delivery with a serverless SQLite backend, allowing instant content updates via an authenticated admin API while keeping the public experience fast, lightweight, and zero-maintenance.

---

## 3. Solution

Project Sun implements a **Worker-first edge architecture**:
- **Static Assets at the Edge**: HTML, CSS, and client-side JS in `public/` are served directly via Cloudflare Workers Assets (`ASSETS` binding) with clean URL routing (`/`, `/portfolio`, `/personal`, `/instagram`, `/vneuron`).
- **Serverless SQLite API**: A custom TypeScript router (`src/router.ts`) and controller layer (`src/api.ts`) handle RESTful API requests (`/api/*`) backed by Cloudflare D1 (`SUNDB` binding).
- **Declarative Project Sync**: Projects can be maintained declaratively in `projects.json` (validated against `projects.schema.json`) and synced to the database via `scripts/sync-projects.mjs`, or managed live through the admin API.

---

## 4. Architecture

### High-Level Request Flow

```text
Client Request
      │
      ▼
Cloudflare Worker (src/index.ts)
      │
      ▼
Request Router (src/router.ts)
      ├──► OPTIONS (CORS Preflight) ──► 204/200 with CORS headers
      ├──► /api/*                   ──► API Controllers (src/api.ts) ──► Cloudflare D1 (SUNDB)
      └──► Page Routes / Static     ──► Cloudflare Assets (public/)
```

### Core Modules

- **`src/index.ts`**: Primary Worker entry point; receives `fetch` events and delegates to `handleRequest`.
- **`src/router.ts`**: Evaluates HTTP method and `pathname`, handles CORS preflight, maps clean page routes (`PAGE_ROUTES`), extracts numeric resource IDs, and dispatches `/api/*` endpoints.
- **`src/api.ts`**: Database controllers for:
  - **Auth & Stats**: `authenticate`, `checkAuth`, `getAdminStats`
  - **Site Settings**: `getSiteSettings`, `updateSiteSettings` (with `DEFAULT_SITE_SETTINGS` fallback and per-field length limits)
  - **Projects**: `getProjects`, `createProject`, `updateProject`, `deleteProject`, `reorderProjects`
  - **Posts**: `getPosts`, `createPost`, `updatePost`, `deletePost`
  - **Links**: `getLinks`, `createLink`, `updateLink`, `deleteLink`
  - **Inquiries**: `submitContactMessage`, `getInquiries`, `deleteInquiry`
- **`migrations/`**: Incremental SQLite schema migrations (`0001` through `0004`) managed by Wrangler D1.
- **`public/`**: Frontend HTML/CSS/JS pages, client-side router (`router.js`), and embedded project showcases (`public/projects/vneuron`, `public/projects/autoreelstudio`).

---

## 5. Tech Stack (What Is Used For What)

| Technology | Role / Purpose |
| :--- | :--- |
| **Cloudflare Workers** | Serverless edge compute runtime hosting both the API and static assets. |
| **TypeScript** | Type-safe backend implementation for the Worker entry, router, and D1 controllers. |
| **Cloudflare D1 (SQLite)** | Serverless relational database (`SUNDB`) storing projects, posts, links, site settings, and inquiries. |
| **Wrangler CLI** | Local development server, D1 migration runner, type generation (`wrangler types`), and deployment tool. |
| **Vanilla HTML / CSS / JS** | Lightweight, zero-build frontend pages and interactive project demos in `public/`. |
| **Vitest + `@cloudflare/vitest-pool-workers`** | Integration testing framework running tests directly inside an isolated Cloudflare Workers runtime. |
| **Node.js (`scripts/sync-projects.mjs`)** | CLI utility to synchronize `projects.json` into the D1 database. |

---

## 6. Techniques & Patterns Used

- **Worker-First Asset Routing**: Configured `run_worker_first: true` in `wrangler.jsonc` so the Worker intercepts requests first, allowing clean URL rewrites (e.g., `/portfolio` -> `/portfolio.html`, `/admin` -> `/index.html`) and API handling before falling back to static assets.
- **Parameterized SQL Queries**: All D1 database operations use `.prepare(...).bind(...)` to prevent SQL injection.
- **Bearer Token Admin Auth**: Mutation and sensitive read endpoints validate `Authorization: Bearer <ADMIN_KEY>` against the `ADMIN_KEY` secret.
- **Schema-Validated Configuration**: `projects.json` is paired with `projects.schema.json` to ensure consistent project metadata.
- **Default Fallback + Input Validation**: `getSiteSettings` merges database rows over `DEFAULT_SITE_SETTINGS`, while `updateSiteSettings` enforces per-key `SITE_SETTING_LIMITS` before persisting.
- **Isolated Worker Testing**: Tests in `test/index.spec.ts` run against the actual Worker fetch handler and D1 binding via `@cloudflare/vitest-pool-workers`.
