# BakeSupply AI

### Your AI-Powered Purchasing Assistant for Bakery Supplies

BakeSupply AI is an AI-powered B2B procurement platform designed to simplify how bakeries discover ingredients, explore supplier catalogues, and manage purchasing enquiries.

Instead of manually searching through multiple supplier websites, bakery owners can simply describe what they want to bake. The AI purchasing assistant helps find matching ingredients, discover suppliers, and prepare purchasing enquiries using natural language.

Built by **Team NexGen Minds** for the **Dev Weekend × Olostep Hackathon**.

---

## The Problem

Bakery owners often spend unnecessary time:

- Searching multiple supplier websites for ingredients.
- Comparing products across different catalogues.
- Finding suppliers that match their requirements.
- Preparing bulk purchasing enquiries manually.
- Keeping track of product availability and inventory.

These disconnected processes make procurement slower and more complicated.

## Our Solution

BakeSupply AI brings supplier discovery, product search, and purchasing assistance into one platform.

Users can describe their recipe or purchasing requirements in natural language, and the AI assistant helps them find relevant ingredients and prepare supplier enquiries.

## Key Features

- **AI Purchasing Assistant:** Understands natural-language recipe and purchasing requirements.
- **Supplier Discovery:** Discovers supplier websites and collects relevant information.
- **Product Discovery:** Finds matching ingredients using supplier catalogue data.
- **Recipe-to-Order:** Converts recipe requirements into ingredient and purchasing requirements.
- **Bulk Enquiries:** Helps prepare enquiries for bulk ingredient purchases.
- **Grounded AI Responses:** Uses verified catalogue information rather than inventing products, prices, or stock.
- **Supplier Dashboard:** Manage products, inventory, enquiries, orders, customers, and analytics.
- **Multi-Tenant Platform:** Separate supplier portals with isolated business data.
- **Inventory Tracking:** Supports stock freshness and reservation tracking.

## How We Use Olostep

Olostep is integrated into BakeSupply AI for website discovery and crawling.

It helps our agent:

1. Discover supplier websites.
2. Crawl websites to collect supplier and catalogue information.
3. Access product information needed for ingredient discovery.
4. Support product matching and supplier purchasing workflows.

The collected information is used by the AI purchasing assistant to provide more grounded responses.

**Olostep integration:** A mock adapter is also available for development and testing when an Olostep API key is not configured.

## How It Works

1. A bakery owner describes a recipe or ingredient requirement.
2. The agent processes the request and identifies relevant ingredients.
3. Supplier discovery and catalogue information help identify matching products.
4. The assistant presents relevant product information.
5. The user can prepare a supplier enquiry or purchasing request.

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js 15 | Application framework |
| React 19 | User interface |
| TypeScript | Application development |
| Tailwind CSS | Styling |
| PostgreSQL | Database |
| Prisma ORM | Database management |
| pgvector | Vector-based retrieval |
| Google Gemini | AI chat and embeddings |
| GLM / Z.AI | Optional AI provider |
| Olostep | Website discovery and crawling |
| Vitest | Unit testing |
| Playwright | End-to-end testing |

## AI Architecture

BakeSupply AI supports multiple AI providers:

- GLM / Z.AI
- Google Gemini
- Deterministic rule-based fallback

The application automatically falls back to another available provider if a configured provider fails.

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL 14+
- PostgreSQL pgvector extension

### 1. Clone the Repository

```bash
git clone https://github.com/nimrahnaeem192/bakesupply-ai.git
cd bakesupply-ai
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create your `.env` file:

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

Configure the required environment variables:

```env
DATABASE_URL="your_postgresql_connection_string"
AUTH_SECRET="your_random_secret"

OLOSTEP_API_KEY="your_olostep_api_key"
GEMINI_API_KEY="your_gemini_api_key"
```

Other optional variables are documented in `.env.example`.

### 4. Prepare the Database

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

### 5. Start the Development Server

```bash
npm run dev
```

Open the local URL displayed in your terminal.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | TypeScript checks |
| `npm run test` | Run unit tests |
| `npm run test:e2e` | Run end-to-end tests |
| `npm run prisma:generate` | Generate Prisma client |
| `npm run prisma:validate` | Validate Prisma schema |
| `npm run prisma:migrate` | Run database migrations |
| `npm run prisma:seed` | Add demo data |

## Project Team

**Team Name:** NexGen Minds

**Team Members:**
- Nimra
- Bilal

**Event:** Dev Weekend × Olostep Hackathon

## Repository

GitHub: https://github.com/nimrahnaeem192/bakesupply-ai


Built to make bakery procurement simpler through AI agents, supplier discovery, and automation.

