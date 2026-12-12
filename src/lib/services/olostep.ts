import { createHash } from "crypto";
import { CrawlStatus, ProductApprovalStatus, UnitOfMeasure } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { slugify } from "@/lib/utils";
import { parseUnitLabel } from "@/lib/services/units";

const OLOSTEP_BASE_URL = "https://api.olostep.com/v1";

export const extractedProductSchema = z.object({
  name: z.string().min(2).max(200),
  brand: z.string().max(120).optional().nullable(),
  description: z.string().max(4000).optional().nullable(),
  category: z.string().max(120).optional().nullable(),
  specifications: z.record(z.unknown()).optional().default({}),
  packSize: z.string().max(120).optional().nullable(),
  publishedPrice: z.number().nonnegative().optional().nullable(),
  currency: z.string().length(3).optional().default("USD"),
  imageUrl: z.string().url().max(500).optional().nullable(),
  sourceUrl: z.string().url().max(500),
  pageTitle: z.string().max(300).optional().nullable(),
});

export type ExtractedProductCandidate = z.infer<typeof extractedProductSchema>;

interface OlostepMapResponse {
  id: string;
  urls_count?: number;
  urls: string[];
  cursor?: string | null;
}

interface OlostepCrawlCreateResponse {
  id: string;
  status?: string;
}

interface OlostepCrawlStatusResponse {
  id: string;
  status: string;
  pages_count?: number;
}

interface OlostepCrawlPagesResponse {
  pages: Array<{
    url: string;
    title?: string;
    retrieve_id?: string;
  }>;
  cursor?: string | null;
}

interface OlostepScrapeResponse {
  id: string;
  url: string;
  retrieve_id?: string;
  result?: {
    markdown_content?: string | null;
    html_content?: string | null;
    json_content?: unknown;
    page_metadata?: {
      status_code?: number;
      title?: string;
    };
  };
}

function getOlostepApiKey(): string | null {
  const key = process.env.OLOSTEP_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function isOlostepLiveConfigured(): boolean {
  return getOlostepApiKey() !== null;
}

async function fetchOlostepWithRetry<T>(
  path: string,
  init: RequestInit,
  maxRetries = 2
): Promise<{ data: T; retryCount: number }> {
  const apiKey = getOlostepApiKey();
  if (!apiKey) {
    throw new Error("OLOSTEP_API_KEY is not configured.");
  }

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(`${OLOSTEP_BASE_URL}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(20000),
      });

      if (response.ok) {
        const data = (await response.json()) as T;
        return { data, retryCount: attempt };
      }

      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`Olostep API transient error: HTTP ${response.status}`);
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        continue;
      }

      const errorText = await response.text();
      throw new Error(`Olostep API error HTTP ${response.status}: ${errorText.slice(0, 300)}`);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error("Olostep request failed after retries.");
}

/**
 * Calls POST https://api.olostep.com/v1/maps to discover URLs on a supplier website.
 */
export async function mapSupplierWebsite(params: {
  url: string;
  topN?: number;
  cursor?: string;
  includeUrls?: string[];
  excludeUrls?: string[];
}): Promise<{ isMock: boolean; urls: string[]; cursor: string | null; jobId: string }> {
  const ssrf = await validateSafeExternalUrl(params.url);
  if (!ssrf.valid || !ssrf.normalizedUrl) {
    throw new Error(`URL blocked by validation/SSRF protection: ${ssrf.reason}`);
  }

  if (!isOlostepLiveConfigured()) {
    const base = ssrf.normalizedUrl.replace(/\/$/, "");
    return {
      isMock: true,
      jobId: `mock_map_${Date.now()}`,
      urls: [
        `${base}/products/couverture-dark-chocolate-70`,
        `${base}/products/uht-whipping-cream-35`,
        `${base}/products/french-cultured-butter-sheet`,
        `${base}/products/madagascar-vanilla-bean-paste`,
      ].slice(0, params.topN ?? 20),
      cursor: null,
    };
  }

  const { data } = await fetchOlostepWithRetry<OlostepMapResponse>("/maps", {
    method: "POST",
    body: JSON.stringify({
      url: ssrf.normalizedUrl,
      top_n: params.topN ?? 50,
      ...(params.cursor ? { cursor: params.cursor } : {}),
      ...(params.includeUrls ? { include_urls: params.includeUrls } : {}),
      ...(params.excludeUrls ? { exclude_urls: params.excludeUrls } : {}),
    }),
  });

  return {
    isMock: false,
    jobId: data.id,
    urls: data.urls ?? [],
    cursor: data.cursor ?? null,
  };
}

/**
 * Extracts structured bakery product data from a crawled markdown page.
 * Never infers inventory or stock levels from website text.
 */
export function parseProductFromMarkdown(params: {
  markdown: string;
  sourceUrl: string;
  pageTitle?: string | null;
}): ExtractedProductCandidate | null {
  const lines = params.markdown
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const heading = lines.find((l) => l.startsWith("# "));
  const name = heading ? heading.replace(/^#+\s*/, "").trim() : params.pageTitle?.trim() || "";
  if (!name || name.length < 2) {
    return null;
  }

  const brandMatch = params.markdown.match(/(?:Brand|Manufacturer)\s*:\s*([^\n]+)/i);
  const categoryMatch = params.markdown.match(/(?:Category)\s*:\s*([^\n]+)/i);
  const packMatch = params.markdown.match(/(?:Pack\s*Size|Net\s*Weight|Packaging|Unit)\s*:\s*([^\n]+)/i);
  const priceMatch = params.markdown.match(/(?:Price|Published\s*Price)\s*:\s*(?:USD|\$)?\s*(\d+(?:\.\d{1,2})?)/i);
  const imageMatch = params.markdown.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i);

  const descriptionLines = lines.filter(
    (l) => !l.startsWith("#") && !/^(Brand|Category|Pack\s*Size|Price|Specifications)\s*:/i.test(l)
  );
  const description = descriptionLines.slice(0, 4).join(" ").slice(0, 1200) || null;

  const candidate = {
    name: name.slice(0, 200),
    brand: brandMatch?.[1]?.trim() ?? null,
    category: categoryMatch?.[1]?.trim() ?? null,
    description,
    specifications: {},
    packSize: packMatch?.[1]?.trim() ?? null,
    publishedPrice: priceMatch?.[1] ? Number(priceMatch[1]) : null,
    currency: "USD",
    imageUrl: imageMatch?.[1] ?? null,
    sourceUrl: params.sourceUrl,
    pageTitle: params.pageTitle ?? name,
  };

  const parsed = extractedProductSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

function parsePackLabel(packSizeRaw: string | null | undefined): {
  label: string;
  packUnit: UnitOfMeasure;
  packQuantity: number;
} {
  if (!packSizeRaw) {
    return { label: "1 Pack", packUnit: "PACK", packQuantity: 1 };
  }
  const match = packSizeRaw.match(/(\d+(?:\.\d+)?)\s*(kg|g|l|litre|litres|ml|pcs|pieces|piece|box|boxes|carton|cartons|pack|packs|bag|bags)/i);
  if (match && match[1] && match[2]) {
    const qty = Number(match[1]);
    const unit = parseUnitLabel(match[2]) ?? "PACK";
    return {
      label: packSizeRaw.trim(),
      packUnit: unit,
      packQuantity: qty > 0 ? qty : 1,
    };
  }
  return { label: packSizeRaw.trim(), packUnit: "PACK", packQuantity: 1 };
}

function generateMockPagesForWebsite(websiteUrl: string): Array<{
  url: string;
  title: string;
  markdown: string;
}> {
  const base = websiteUrl.replace(/\/$/, "");
  return [
    {
      url: `${base}/products/belgian-dark-couverture-70`,
      title: "Belgian Dark Couverture Chocolate 70% | Supplier Catalogue",
      markdown: [
        "# Belgian Dark Couverture Chocolate 70%",
        "Brand: Callebaut Artisanal",
        "Category: Chocolate & Couverture",
        "Pack Size: 2.5 kg",
        "Price: $42.50",
        "High-fluidity 70.5% cocoa solids dark couverture engineered for cake coating, tempering, ganache, and moulded pralines.",
      ].join("\n"),
    },
    {
      url: `${base}/products/heavy-whipping-cream-35`,
      title: "Dairy Whipping Cream 35% Fat | Supplier Catalogue",
      markdown: [
        "# Dairy Whipping Cream 35% Fat",
        "Brand: Elle & Vire Professionnel",
        "Category: Dairy & Cream",
        "Pack Size: 1 litre",
        "Price: $6.80",
        "Ultra-pasteurized French dairy whipping cream with 35.1% butterfat for stable piping, mousse, and chantilly.",
      ].join("\n"),
    },
    {
      url: `${base}/products/cultured-pastry-butter-sheet`,
      title: "Cultured Lamination Butter Sheet 84% | Supplier Catalogue",
      markdown: [
        "# Cultured Lamination Butter Sheet 84%",
        "Brand: Normandy Gold",
        "Category: Butter & Fats",
        "Pack Size: 2 kg",
        "Price: $24.00",
        "Dry-butterfat lamination sheet designed for flaky croissants, danishes, and puff pastry.",
      ].join("\n"),
    },
    {
      url: `${base}/products/invalid-empty-promo-page`,
      title: "",
      markdown: "Promo banner",
    },
  ];
}

/**
 * Executes a full discovery, crawl/scrape, status check, pagination, duplicate detection,
 * and pending-review product extraction job strictly isolated to one supplierId.
 */
export async function executeSupplierCrawlJob(params: {
  supplierId: string;
  websiteId: string;
  mode: "map" | "crawl" | "scrape";
  maxPages: number;
  maxDepth: number;
  includeUrls?: string[];
  excludeUrls?: string[];
}) {
  const website = await prisma.website.findFirst({
    where: { id: params.websiteId, supplierId: params.supplierId },
  });
  if (!website) {
    throw new Error("Website record not found for this supplier.");
  }

  const ssrf = await validateSafeExternalUrl(website.url);
  if (!ssrf.valid || !ssrf.normalizedUrl) {
    throw new Error(`Website URL failed SSRF validation: ${ssrf.reason}`);
  }

  const isMock = !isOlostepLiveConfigured();

  const job = await prisma.crawlJob.create({
    data: {
      supplierId: params.supplierId,
      websiteId: website.id,
      mode: params.mode,
      status: CrawlStatus.RUNNING,
      isMock,
      startedAt: new Date(),
    },
  });

  try {
    let totalRetries = 0;
    let discoveredUrls: string[] = [];
    const crawledPages: Array<{
      url: string;
      title: string;
      markdown: string;
      httpStatus: number;
    }> = [];

    if (isMock) {
      // Clearly labelled mock adapter when OLOSTEP_API_KEY is absent
      const mockPages = generateMockPagesForWebsite(ssrf.normalizedUrl).slice(0, params.maxPages);
      discoveredUrls = mockPages.map((p) => p.url);
      if (params.mode !== "map") {
        for (const p of mockPages) {
          crawledPages.push({ ...p, httpStatus: 200 });
        }
      }
    } else {
      // Live Olostep v1 workflow
      const mapResult = await mapSupplierWebsite({
        url: ssrf.normalizedUrl,
        topN: params.maxPages,
        includeUrls: params.includeUrls,
        excludeUrls: params.excludeUrls,
      });
      discoveredUrls = mapResult.urls;

      if (params.mode === "crawl") {
        const crawlCreate = await fetchOlostepWithRetry<OlostepCrawlCreateResponse>("/crawls", {
          method: "POST",
          body: JSON.stringify({
            start_url: ssrf.normalizedUrl,
            max_pages: params.maxPages,
            max_depth: params.maxDepth,
            ...(params.includeUrls ? { include_urls: params.includeUrls } : {}),
            ...(params.excludeUrls ? { exclude_urls: params.excludeUrls } : {}),
          }),
        });
        totalRetries += crawlCreate.retryCount;

        await prisma.crawlJob.update({
          where: { id: job.id },
          data: { olostepJobId: crawlCreate.data.id },
        });

        // Poll status up to 5 times for short synchronous jobs; otherwise persist cursor
        let crawlStatus = "in_progress";
        for (let poll = 0; poll < 5; poll++) {
          const statusRes = await fetchOlostepWithRetry<OlostepCrawlStatusResponse>(
            `/crawls/${crawlCreate.data.id}`,
            { method: "GET" }
          );
          totalRetries += statusRes.retryCount;
          crawlStatus = statusRes.data.status;
          if (crawlStatus === "completed" || crawlStatus === "failed") break;
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }

        // Paginate crawl pages using cursor
        let cursor: string | null = null;
        do {
          const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
          const pagesRes = await fetchOlostepWithRetry<OlostepCrawlPagesResponse>(
            `/crawls/${crawlCreate.data.id}/pages${query}`,
            { method: "GET" }
          );
          totalRetries += pagesRes.retryCount;
          for (const pg of pagesRes.data.pages ?? []) {
            if (!pg.retrieve_id) continue;
            const retrieved = await fetchOlostepWithRetry<OlostepScrapeResponse>(
              `/retrieve?retrieve_id=${encodeURIComponent(pg.retrieve_id)}`,
              { method: "GET" }
            );
            totalRetries += retrieved.retryCount;
            crawledPages.push({
              url: pg.url,
              title: pg.title ?? retrieved.data.result?.page_metadata?.title ?? "",
              markdown: retrieved.data.result?.markdown_content ?? "",
              httpStatus: retrieved.data.result?.page_metadata?.status_code ?? 200,
            });
          }
          cursor = pagesRes.data.cursor ?? null;
        } while (cursor && crawledPages.length < params.maxPages);
      } else if (params.mode === "scrape") {
        for (const targetUrl of discoveredUrls.slice(0, Math.min(params.maxPages, 10))) {
          const scrapeRes = await fetchOlostepWithRetry<OlostepScrapeResponse>("/scrapes", {
            method: "POST",
            body: JSON.stringify({
              url_to_scrape: targetUrl,
              formats: ["markdown"],
            }),
          });
          totalRetries += scrapeRes.retryCount;
          crawledPages.push({
            url: targetUrl,
            title: scrapeRes.data.result?.page_metadata?.title ?? "",
            markdown: scrapeRes.data.result?.markdown_content ?? "",
            httpStatus: scrapeRes.data.result?.page_metadata?.status_code ?? 200,
          });
        }
      }
    }

    let productsExtracted = 0;
    let duplicatesSkipped = 0;
    let invalidCount = 0;
    const now = new Date();

    for (const page of crawledPages) {
      const contentHash = createHash("sha256").update(page.markdown).digest("hex");

      await prisma.webPage.upsert({
        where: {
          supplierId_url: { supplierId: params.supplierId, url: page.url },
        },
        update: {
          crawlJobId: job.id,
          title: page.title || null,
          markdownContent: page.markdown,
          httpStatus: page.httpStatus,
          extractedAt: now,
          crawlStatus: CrawlStatus.COMPLETED,
          contentHash,
        },
        create: {
          supplierId: params.supplierId,
          websiteId: website.id,
          crawlJobId: job.id,
          url: page.url,
          title: page.title || null,
          markdownContent: page.markdown,
          httpStatus: page.httpStatus,
          extractedAt: now,
          crawlStatus: CrawlStatus.COMPLETED,
          contentHash,
        },
      });

      const candidate = parseProductFromMarkdown({
        markdown: page.markdown,
        sourceUrl: page.url,
        pageTitle: page.title,
      });

      if (!candidate) {
        invalidCount++;
        continue;
      }

      const productSlug = slugify(candidate.name);
      const existing = await prisma.product.findFirst({
        where: {
          supplierId: params.supplierId,
          OR: [{ sourceUrl: candidate.sourceUrl }, { slug: productSlug }],
        },
      });

      if (existing) {
        duplicatesSkipped++;
        continue;
      }

      let categoryId: string | null = null;
      if (candidate.category) {
        const catSlug = slugify(candidate.category);
        const cat = await prisma.productCategory.upsert({
          where: { supplierId_slug: { supplierId: params.supplierId, slug: catSlug } },
          update: { name: candidate.category },
          create: {
            supplierId: params.supplierId,
            name: candidate.category,
            slug: catSlug,
          },
        });
        categoryId = cat.id;
      }

      let brandId: string | null = null;
      if (candidate.brand) {
        const brandSlug = slugify(candidate.brand);
        const brand = await prisma.productBrand.upsert({
          where: { supplierId_slug: { supplierId: params.supplierId, slug: brandSlug } },
          update: { name: candidate.brand },
          create: {
            supplierId: params.supplierId,
            name: candidate.brand,
            slug: brandSlug,
          },
        });
        brandId = brand.id;
      }

      const packInfo = parsePackLabel(candidate.packSize);
      const sku = `EXT-${slugify(candidate.name).slice(0, 14).toUpperCase()}-${Date.now().toString().slice(-4)}`;

      // Create product in PENDING_REVIEW (never auto-published, never infers inventory!)
      const createdProduct = await prisma.product.create({
        data: {
          supplierId: params.supplierId,
          categoryId,
          brandId,
          name: candidate.name,
          slug: productSlug,
          description: candidate.description ?? null,
          specifications: (candidate.specifications ?? {}) as Record<string, string>,
          imageUrl: candidate.imageUrl ?? null,
          sourceUrl: candidate.sourceUrl,
          pageTitle: candidate.pageTitle ?? null,
          extractedAt: now,
          crawlStatus: isMock ? "MOCK_EXTRACTED" : "COMPLETED",
          approvalStatus: ProductApprovalStatus.PENDING_REVIEW,
          isEnabled: false,
        },
      });

      const variant = await prisma.productVariant.create({
        data: {
          supplierId: params.supplierId,
          productId: createdProduct.id,
          sku,
          name: packInfo.label,
        },
      });

      const packSize = await prisma.productPackSize.create({
        data: {
          supplierId: params.supplierId,
          variantId: variant.id,
          label: packInfo.label,
          packUnit: packInfo.packUnit,
          packQuantity: packInfo.packQuantity,
          baseUnit:
            packInfo.packUnit === "KG" ||
            packInfo.packUnit === "G" ||
            packInfo.packUnit === "LITRE" ||
            packInfo.packUnit === "ML"
              ? packInfo.packUnit
              : null,
          baseQuantityPerPack:
            packInfo.packUnit === "KG" ||
            packInfo.packUnit === "G" ||
            packInfo.packUnit === "LITRE" ||
            packInfo.packUnit === "ML"
              ? packInfo.packQuantity
              : null,
          isConversionVerified:
            packInfo.packUnit === "KG" ||
            packInfo.packUnit === "G" ||
            packInfo.packUnit === "LITRE" ||
            packInfo.packUnit === "ML",
          isDefault: true,
        },
      });

      if (candidate.publishedPrice !== null && candidate.publishedPrice !== undefined) {
        await prisma.supplierPrice.create({
          data: {
            supplierId: params.supplierId,
            variantId: variant.id,
            packSizeId: packSize.id,
            publishedPrice: candidate.publishedPrice,
            currency: candidate.currency,
          },
        });
      }

      productsExtracted++;
    }

    const updatedJob = await prisma.crawlJob.update({
      where: { id: job.id },
      data: {
        status: CrawlStatus.COMPLETED,
        pagesDiscovered: discoveredUrls.length,
        pagesCrawled: crawledPages.length,
        productsExtracted,
        duplicatesSkipped,
        invalidCount,
        retryCount: totalRetries,
        completedAt: new Date(),
      },
    });

    await prisma.website.update({
      where: { id: website.id },
      data: {
        lastMappedAt: new Date(),
        ...(crawledPages.length > 0 ? { lastCrawledAt: new Date() } : {}),
      },
    });

    return updatedJob;
  } catch (error) {
    await prisma.crawlJob.update({
      where: { id: job.id },
      data: {
        status: CrawlStatus.FAILED,
        errorMessage: error instanceof Error ? error.message : "Crawl job failed",
        completedAt: new Date(),
      },
    });
    throw error;
  }
}
