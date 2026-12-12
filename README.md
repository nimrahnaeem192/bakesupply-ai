# BakeSupply AI

**Your AI Purchasing Assistant for Bakery Supplies**

BakeSupply AI is an AI-powered B2B procurement platform that simplifies how bakeries discover products, check supplier catalogues, manage purchasing, and interact with suppliers. Each supplier gets an isolated, branded portal with a grounded AI purchasing assistant that only answers from verified catalogue data.

## Highlights

- **Multi-tenant supplier platform** with strict per-tenant data isolation and role-based access.
- **Grounded AI purchasing assistant** that answers only from verified supplier facts (no invented products, prices, or stock).
- **Supplier dashboard** for catalogue, inventory, enquiries, orders, customers, crawl jobs, analytics, and chatbot settings.
- **Public supplier portal** (`/s/[slug]`) with a branded chatbot, product discovery, and enquiry/order flow.
- **Website discovery and crawling** via Olostep (with a mock adapter fallback).
- **Recipe-to-order and bulk enquiry parsing** from natural language.
- **Live and offline AI** — Gemini first, optional GLM provider, and a deterministic rule-based fallback.
- **Inventory, reservations, and stock freshness** tracking with pgvector-powered retrieval.

## Technology Stack

- **Next.js 15** (App Router) and **React 19**
- **TypeScript**
- **Tailwind CSS** with Radix UI primitives
- **Prisma ORM 6** with **PostgreSQL + pgvector**
- **Google Gemini** (`@google/genai`) for chat and 768-dimension embeddings
- **GLM / Zhipu (Z.AI)** as an optional alternative LLM provider
- **Olostep** for website discovery and crawling
- **Vitest** for unit tests and **Playwright** for end-to-end tests

## Project Structure

```
prisma/
  schema.prisma          # Data model (24+ models, pgvector embeddings)
  migrations/            # SQL migrations, including pgvector setup
  seed.ts                # Demo tenants, users, catalogue, and orders
src/
  app/
    s/[slug]/            # Public supplier portal + chatbot
    dashboard/           # Supplier dashboard (catalogue, inventory, orders, ...)
    login/ onboarding/   # Auth and onboarding
    api/                 # Route handlers (auth, supplier, portal, jobs, upload, health)
  lib/
    services/            # AI (gemini, glm, chatbot, retrieval), crawling, inventory
    security/            # Sessions, tenant guards, password hashing
    validation/          # Zod schemas
```

## Prerequisites

- **Node.js 20+**
- **PostgreSQL 14+** with the **pgvector** extension available

## Getting Started

1. Install dependencies:

   ```
   npm install
   ```

2. Create your local environment file and fill in the values:

   ```
   cp .env.example .env
   ```

   On Windows PowerShell:

   ```
   Copy-Item .env.example .env
   ```

3. Prepare the database (requires `DATABASE_URL`) and generate the Prisma client:

   ```
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   ```

   For an existing database in a deployed environment, apply migrations with `npx prisma migrate deploy`.

4. Start the development server:

   ```
   npm run dev
   ```

   Open the URL printed by the development server.

Health check: `GET /api/health` reports database connectivity and the status of each integration (Olostep, GLM, Gemini).

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (pgvector enabled). |
| `AUTH_SECRET` | Yes | Secret used to sign session tokens. Use a long random value. |
| `RESERVATION_TTL_MINUTES` | No | Stock reservation expiry in minutes (default `30`). |
| `OLOSTEP_API_KEY` | No | Enables live website discovery/crawling; mock adapter is used when empty. |
| `GEMINI_API_KEY` | No | Enables live Gemini chat and embeddings; deterministic fallback is used when empty. |
| `GEMINI_CHAT_MODEL` | No | Gemini chat model (default `gemini-3.5-flash-lite`). |
| `GLM_ACCESS_ID` | No | GLM access id; optional alternative LLM provider. |
| `GLM_API_KEY` | No | GLM secret or `{accessId}.{secret}`; used before Gemini when valid. |
| `GLM_BASE_URL` | No | GLM API base URL. |
| `GLM_CHAT_MODEL` | No | GLM chat model (default `glm-4-flash`). |

AI behaviour: the assistant tries **GLM → Gemini → deterministic fallback**. If a configured provider fails (for example an invalid key), it automatically falls back to the next provider. Embeddings use `gemini-embedding-001` at 768 dimensions.

## Demo Accounts (from the seed file)

| Role | Email | Password |
| --- | --- | --- |
| Platform Admin | `admin@bakesupply.ai` | `AdminBake123!` |
| Supplier Owner (Artisan Cocoa) | `owner@artisancocoa.demo` | `SupplierA123!` |
| Supplier Staff (Artisan Cocoa) | `staff@artisancocoa.demo` | `StaffA123!` |
| Bakery Customer (Sweet Crumb) | `buyer@sweetcrumb.demo` | `CustomerA123!` |
| Supplier Owner (Golden Grain) | `owner@goldengrain.demo` | `SupplierB123!` |

Public portal example: `/s/artisan-cocoa`

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run build` | Build for production. |
| `npm run start` | Run the production build. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Type-check with TypeScript. |
| `npm run test` | Run unit tests (Vitest). |
| `npm run test:e2e` | Run end-to-end tests (Playwright). |
| `npm run prisma:generate` | Generate the Prisma client. |
| `npm run prisma:validate` | Validate the Prisma schema. |
| `npm run prisma:migrate` | Create/apply migrations in development. |
| `npm run prisma:seed` | Seed demo data. |

## Testing and Checks

```
npm run typecheck
npm run lint
npm run test
npm run build
```

## Project Progress

See [PROJECT_PROGRESS.md](./PROJECT_PROGRESS.md) for implementation progress and roadmap.

## Security

Never commit `.env` files, API keys, passwords, or database credentials. `.env` is gitignored; keep only empty placeholders in `.env.example`. Tenant access is enforced server-side for every supplier and portal route.

## License

To be determined by the repository owner.
