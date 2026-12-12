# BakeSupply AI

**Tagline:** *Your AI Purchasing Assistant for Bakery Supplies.*

BakeSupply AI is a multi-tenant B2B bakery procurement SaaS platform where each bakery supplier operates an independent business workspace, product catalogue, multi-source inventory, customer roster, and AI purchasing chatbot.

## Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```env
DATABASE_URL="postgresql://bakesupply:bakesupply_dev_password@localhost:5432/bakesupply_ai"
AUTH_SECRET="replace-with-at-least-32-character-random-secret"
OLOSTEP_API_KEY=""
GEMINI_API_KEY=""
```

- When `OLOSTEP_API_KEY` is empty, website crawls run through a clearly labelled **Mock Adapter** (`isMock: true`).
- When `GEMINI_API_KEY` is empty, chat intent extraction and responses use a clearly labelled **Deterministic Local Fallback** (`isMock: true`).

## Local Setup

1. Start PostgreSQL + pgvector via Docker:
   ```bash
   docker compose up -d
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate Prisma client, run migrations, and seed demo data:
   ```bash
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   ```
4. Run development server:
   ```bash
   npm run dev
   ```
5. Run tests & checks:
   ```bash
   npm run typecheck
   npm run lint
   npm run test
   npm run build
   ```
