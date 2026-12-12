# BakeSupply AI — Project Progress

**Product:** BakeSupply AI — *Your AI Purchasing Assistant for Bakery Supplies*  
**Current Status:** Phase 1 Complete (Foundation, Multi-Tenant Architecture, Supplier Management, Inventory, Olostep & AI Purchasing Chatbot Foundation)

---

## Completed in Phase 1

- **Project & UI Design System**
  - Next.js 15 App Router, React 19, TypeScript strict mode, Tailwind CSS, shadcn/ui primitives, Lucide icons, Recharts.
  - Applied exact 5-colour palette (`#4B2E2A` Deep Espresso, `#7A4A3A` Roasted Brown, `#B98B6A` Warm Tan, `#E9D8C6` Soft Beige, `#F7F2EC` Warm Cream).
- **Database & Multi-Tenant Prisma Schema (`prisma/schema.prisma`)**
  - PostgreSQL + `pgvector` extension (`vector(768)` on `KnowledgeChunk`).
  - All 24 core models implemented with composite `[id, supplierId]` foreign keys enforcing cross-tenant isolation at the database constraint level.
  - Decimal types for monetary values and quantities; `prisma/seed.ts` for two isolated demo tenants (`artisan-cocoa` and `golden-grain`).
- **Authentication, RBAC & Multi-Tenant Security**
  - Salted `scrypt` password hashing, HMAC-SHA256 HTTP-only sessions backed by `Session` table.
  - Roles: `PLATFORM_ADMIN`, `SUPPLIER_OWNER`, `SUPPLIER_STAFF`, `BAKERY_CUSTOMER`.
  - Server-side `requireSession`, `assertHasRole`, `assertTenantAccess`, `resolveAuthorizedSupplierId`, `assertRecordBelongsToTenant`.
  - SSRF validation (`src/lib/security/ssrf.ts`), Zod input validation, file upload validation, and `AuditLog` tracking.
- **Supplier Registration & Onboarding (`/onboarding`)**
  - Collects business details, owner account, contact info, website URL, logo upload, address, and business-specific chatbot settings, creating an isolated workspace.
- **Olostep Website Discovery & Catalogue Extraction (`src/lib/services/olostep.ts`)**
  - Official Olostep v1 `/v1/maps`, `/v1/crawls`, `/v1/crawls/{id}`, `/v1/crawls/{id}/pages`, `/v1/retrieve`, and `/v1/scrapes` integration with pagination, retries, duplicate detection, and SSRF protection.
  - Clearly labelled mock adapter when `OLOSTEP_API_KEY` is unset; never infers inventory from website text; sends extracted items to `PENDING_REVIEW`.
- **Inventory Management — All 3 Methods (`src/lib/services/inventory.ts`)**
  - **Method A:** Configurable Supplier Inventory API adapter with SSRF check, auth header support, Zod validation, and sync status.
  - **Method B:** CSV/Excel (`.csv` & `.xlsx`) upload via `exceljs`, custom column mapping, SKU matching, duplicate detection, dry-run preview, error reporting, and transactional commit.
  - **Method C:** Manual Inventory Dashboard CRUD, movement audit trail, and stock freshness (`VERIFIED`, `UNVERIFIED`, `STALE`).
- **Supplier Dashboard (All 11 Pages under `/dashboard/*`)**
  - Overview, Product Catalogue, Inventory, Website Sources, Crawl Jobs, Customers, Enquiries, Orders, Analytics (Recharts from persisted DB records), Chatbot Settings, Business Settings.
- **Customer Interface & AI Purchasing Chatbot (`/s/[slug]`)**
  - Isolated per-supplier customer registration/login and purchasing chatbot (`src/lib/services/chatbot.ts`, `src/lib/services/gemini.ts`, `src/lib/services/retrieval.ts`, `src/lib/services/units.ts`).
  - Smart Ingredient Finder (exact matches vs. alternatives separated), Recipe-to-Order Generator (refuses to invent recipes; supports customer recipes and clearly disclosed sample recipes; calculates `packsRequired` & `expectedExcessQty`), Unit & Pack Conversion, Catalogue Q&A, Same-Supplier Product Comparison, and PostgreSQL + pgvector retrieval strictly filtered by `supplierId`.

---

## Completed in Phase 2 (this pass)

- **Schema & migration extension (`prisma/schema.prisma`, new migration)**
  - Added `EnquiryLineItem`, `StockReservation`, reservation/order conversion statuses, quotation fields, and order approval/pricing fields.
- **Purchasing workflow hardening**
  - Structured enquiry creation with server-side price/availability calculation (`src/lib/services/purchasing.ts`, `money.ts`).
  - Supplier quotation flow, customer quote approval -> order creation, explicit confirmation checks, and order status transition guards.
  - Transactional verified-stock reservation with expiry/release/fulfilment conversion (`src/lib/services/reservations.ts`, expiry job route).
- **AI / chatbot upgrades**
  - Added `BULK_ENQUIRY` intent parsing and structured bulk enquiry draft generation with missing-info flags and no auto-substitution (`bulk-enquiry.ts`, `chatbot.ts`, `gemini.ts`).
  - Availability/stock labels centralized (`availability.ts`) and reused across chat/enquiry/order flows.
  - Pluggable live LLM provider: GLM (Zhipu/Z.AI) is attempted first, then Gemini, with a deterministic local fallback when no live key is configured (`src/lib/services/glm.ts`, `gemini.ts`).
- **Portal & dashboard wiring**
  - Customer portal supports enquiry notes/confirmation copy, quote review, and approve-quote -> create-order action.
  - Supplier overview analytics now include product demand aggregation from enquiry/order line items.
  - Health endpoint reports phase 2.

## Remaining / Production Follow-ups

- Apply migrations/seed against a live PostgreSQL + pgvector instance (`npx prisma migrate deploy && npx prisma db seed`) and verify HNSW index in DB.
- Run live end-to-end verification with real `OLOSTEP_API_KEY` / `GLM_API_KEY` / `GEMINI_API_KEY` credentials.
- Wire reservation-expiry job to deployment scheduler/cron (endpoint exists at `POST /api/jobs/reservations/expire` with bearer secret).
- Expand supplier UI for line-level quoting/edits and add authenticated Playwright flows against seeded DB.
- Add background crawl polling/queue worker for long-running crawl refreshes and production observability.
