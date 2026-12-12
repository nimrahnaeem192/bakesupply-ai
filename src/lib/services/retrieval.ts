import { KnowledgeSourceType, Prisma, ProductApprovalStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateEmbedding } from "@/lib/services/gemini";

export interface TenantProductRecord {
  id: string;
  supplierId: string;
  name: string;
  slug: string;
  description: string | null;
  intendedUses: string[];
  specifications: Prisma.JsonValue;
  imageUrl: string | null;
  sourceUrl: string | null;
  pageTitle: string | null;
  categoryName: string | null;
  brandName: string | null;
  variants: Array<{
    id: string;
    sku: string;
    name: string;
    packSizes: Array<{
      id: string;
      label: string;
      packUnit: string;
      packQuantity: string;
      baseUnit: string | null;
      baseQuantityPerPack: string | null;
      isConversionVerified: boolean;
      allowPartialPack: boolean;
      isDefault: boolean;
    }>;
    publishedPrice: string | null;
    currency: string;
    inventory: {
      availableQty: string;
      reservedQty: string;
      incomingQty: string;
      reorderThreshold: string;
      unit: string;
      source: string;
      freshness: string;
      lastUpdatedAt: Date;
    } | null;
  }>;
}

/**
 * Indexes an approved product into KnowledgeChunk for a single supplierId,
 * storing a pgvector embedding when GEMINI_API_KEY is available.
 */
export async function indexProductKnowledgeChunk(params: {
  supplierId: string;
  productId: string;
}): Promise<void> {
  const product = await prisma.product.findFirst({
    where: { id: params.productId, supplierId: params.supplierId },
    include: {
      category: { select: { name: true } },
      brand: { select: { name: true } },
      variants: {
        include: {
          packSizes: true,
          supplierPrices: { where: { isActive: true }, orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
    },
  });

  if (!product) return;

  const packSummaries = product.variants
    .map((v) => {
      const packs = v.packSizes.map((p) => p.label).join(", ");
      const price = v.supplierPrices[0]?.publishedPrice?.toString();
      return `${v.name} (SKU: ${v.sku}, Packs: ${packs || "N/A"}, Price: ${price ?? "N/A"})`;
    })
    .join("; ");

  const content = [
    `Product: ${product.name}`,
    product.brand ? `Brand: ${product.brand.name}` : "",
    product.category ? `Category: ${product.category.name}` : "",
    product.intendedUses.length > 0 ? `Intended Uses: ${product.intendedUses.join(", ")}` : "",
    product.description ? `Description: ${product.description}` : "",
    packSummaries ? `Variants: ${packSummaries}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const existing = await prisma.knowledgeChunk.findFirst({
    where: {
      supplierId: params.supplierId,
      productId: product.id,
      sourceType: KnowledgeSourceType.PRODUCT,
    },
  });

  const chunk = existing
    ? await prisma.knowledgeChunk.update({
        where: { id: existing.id },
        data: { title: product.name, content },
      })
    : await prisma.knowledgeChunk.create({
        data: {
          supplierId: params.supplierId,
          productId: product.id,
          sourceType: KnowledgeSourceType.PRODUCT,
          title: product.name,
          content,
        },
      });

  const embedRes = await generateEmbedding(content);
  if (embedRes.embedding && embedRes.model) {
    const vectorLiteral = `[${embedRes.embedding.join(",")}]`;
    await prisma.$executeRawUnsafe(
      `UPDATE "KnowledgeChunk" SET embedding = $1::vector, "embeddingModel" = $2 WHERE id = $3 AND "supplierId" = $4`,
      vectorLiteral,
      embedRes.model,
      chunk.id,
      params.supplierId
    );
  }
}

/**
 * Fetches approved & enabled products strictly filtered by supplierId.
 */
export async function getApprovedSupplierProducts(
  supplierId: string
): Promise<TenantProductRecord[]> {
  const rows = await prisma.product.findMany({
    where: {
      supplierId,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
    },
    include: {
      category: { select: { name: true } },
      brand: { select: { name: true } },
      variants: {
        where: { isActive: true, supplierId },
        include: {
          packSizes: { where: { supplierId } },
          supplierPrices: {
            where: { isActive: true, supplierId },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          inventory: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return rows.map((p) => ({
    id: p.id,
    supplierId: p.supplierId,
    name: p.name,
    slug: p.slug,
    description: p.description,
    intendedUses: p.intendedUses,
    specifications: p.specifications,
    imageUrl: p.imageUrl,
    sourceUrl: p.sourceUrl,
    pageTitle: p.pageTitle,
    categoryName: p.category?.name ?? null,
    brandName: p.brand?.name ?? null,
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      name: v.name,
      packSizes: v.packSizes.map((ps) => ({
        id: ps.id,
        label: ps.label,
        packUnit: ps.packUnit,
        packQuantity: ps.packQuantity.toString(),
        baseUnit: ps.baseUnit,
        baseQuantityPerPack: ps.baseQuantityPerPack?.toString() ?? null,
        isConversionVerified: ps.isConversionVerified,
        allowPartialPack: ps.allowPartialPack,
        isDefault: ps.isDefault,
      })),
      publishedPrice: v.supplierPrices[0]?.publishedPrice?.toString() ?? null,
      currency: v.supplierPrices[0]?.currency ?? "USD",
      inventory: v.inventory
        ? {
            availableQty: v.inventory.availableQty.toString(),
            reservedQty: v.inventory.reservedQty.toString(),
            incomingQty: v.inventory.incomingQty.toString(),
            reorderThreshold: v.inventory.reorderThreshold.toString(),
            unit: v.inventory.unit,
            source: v.inventory.source,
            freshness: v.inventory.freshness,
            lastUpdatedAt: v.inventory.lastUpdatedAt,
          }
        : null,
    })),
  }));
}

/**
 * Performs tenant-isolated semantic + keyword knowledge retrieval using pgvector when available
 * and strictly enforced `supplierId` filtering on every query.
 */
export async function retrieveSupplierKnowledge(params: {
  supplierId: string;
  query: string;
  limit?: number;
}): Promise<{
  chunks: Array<{
    id: string;
    supplierId: string;
    productId: string | null;
    title: string;
    content: string;
    sourceType: KnowledgeSourceType;
    score: number;
  }>;
  usedVectorSearch: boolean;
}> {
  const limit = params.limit ?? 8;
  const embedRes = await generateEmbedding(params.query);

  if (embedRes.embedding) {
    try {
      const vectorLiteral = `[${embedRes.embedding.join(",")}]`;
      const rows = await prisma.$queryRawUnsafe<
        Array<{
          id: string;
          supplierId: string;
          productId: string | null;
          title: string;
          content: string;
          sourceType: KnowledgeSourceType;
          distance: number;
        }>
      >(
        `SELECT id, "supplierId", "productId", title, content, "sourceType", (embedding <=> $1::vector) AS distance
         FROM "KnowledgeChunk"
         WHERE "supplierId" = $2 AND embedding IS NOT NULL
         ORDER BY embedding <=> $1::vector ASC
         LIMIT $3`,
        vectorLiteral,
        params.supplierId,
        limit
      );

      if (rows.length > 0) {
        return {
          chunks: rows.map((r) => ({
            id: r.id,
            supplierId: r.supplierId,
            productId: r.productId,
            title: r.title,
            content: r.content,
            sourceType: r.sourceType,
            score: Math.max(0, 1 - Number(r.distance)),
          })),
          usedVectorSearch: true,
        };
      }
    } catch (err) {
      console.warn("pgvector query fallback to keyword search:", err);
    }
  }

  // Tenant-isolated structured keyword fallback
  const terms = params.query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const chunks = await prisma.knowledgeChunk.findMany({
    where: {
      supplierId: params.supplierId,
      ...(terms.length > 0
        ? {
            OR: terms.flatMap((t) => [
              { title: { contains: t, mode: "insensitive" as const } },
              { content: { contains: t, mode: "insensitive" as const } },
            ]),
          }
        : {}),
    },
    take: limit,
    orderBy: { updatedAt: "desc" },
  });

  return {
    chunks: chunks.map((c) => ({
      id: c.id,
      supplierId: c.supplierId,
      productId: c.productId,
      title: c.title,
      content: c.content,
      sourceType: c.sourceType,
      score: 0.75,
    })),
    usedVectorSearch: false,
  };
}
