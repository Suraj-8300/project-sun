# Project Sun

A full-stack personal website, portfolio, and content management platform built on **Cloudflare Workers** and **Cloudflare D1 (SQLite)**.

## Features

- **Public Portfolio & Personal Pages**: Static-first pages served at `/`, `/portfolio`, `/personal`, `/instagram`, and `/vneuron` (`/projects/vneuron`).
- **Dynamic Content & Admin API**: RESTful endpoints for managing projects, posts, links, site settings, and contact inquiries, protected by `ADMIN_KEY` bearer authentication.
- **Database Migrations & Seeding**: Versioned SQLite migrations in `migrations/` and a project sync script (`npm run sync`) backed by `projects.json` and `projects.schema.json`.
- **Edge-Ready Testing**: Automated integration tests using Vitest and `@cloudflare/vitest-pool-workers`.

## Tech Stack

- **Runtime**: Cloudflare Workers (TypeScript)
- **Database**: Cloudflare D1 (SQLite)
- **Frontend**: Vanilla HTML, CSS, and JavaScript (`public/`)
- **Testing**: Vitest + `@cloudflare/vitest-pool-workers`
- **Tooling**: Wrangler CLI, TypeScript

## Getting Started

### Prerequisites

- Node.js (v18+)
- Cloudflare Wrangler CLI (`npm install` includes it as a dev dependency)

### Installation

```bash
npm install
```

### Environment Setup

Copy `.dev.vars.example` to `.dev.vars` and set your `ADMIN_KEY`:

```bash
cp .dev.vars.example .dev.vars
```

### Development

Start the local development server:

```bash
npm run dev
```

### Testing

Run the test suite:

```bash
npm test
```

### Syncing Projects

Sync project entries from `projects.json`:

```bash
npm run sync
```

### Deployment

Deploy to Cloudflare Workers:

```bash
npm run deploy
```

## Project Structure

```text
├── migrations/          # D1 SQLite database migrations
├── public/              # Static frontend assets (HTML, CSS, JS, project demos)
├── scripts/             # Utility scripts (e.g., sync-projects.mjs)
├── src/                 # Cloudflare Worker source (index.ts, router.ts, api.ts)
├── test/                # Vitest Worker integration tests
├── projects.json        # Declarative project catalog
├── projects.schema.json # JSON schema for projects.json
├── schema.sql           # Base database schema
└── wrangler.jsonc       # Cloudflare Workers & D1 configuration
```

## License

Private project.
