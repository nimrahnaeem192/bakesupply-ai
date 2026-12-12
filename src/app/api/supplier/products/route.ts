import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { indexProductKnowledgeChunk } from "@/lib/services/retrieval";
import { productCreateSchema } from "@/lib/validation/schemas";
import { slugify } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    assertHasRole(session, [
      UserRole.PLATFORM_ADMIN,
      UserRole.SUPPLIER_OWNER,
      UserRole.SUPPLIER_STAFF,
    ]);
    const supplierId = resolveAuthorizedSupplierId(
      session,
      req.nextUrl.searchParams.get("supplierId")
    );

    const statusFilter = req.nextUrl.searchParams.get("status");

    const products = await prisma.product.findMany({
      where: {
        supplierId,
        ...(statusFilter ? { approvalStatus: statusFilter as never } : {}),
      },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        variants: {
          where: { supplierId },
          include: {
            packSizes: { where: { supplierId } },
            supplierPrices: { where: { supplierId, isActive: true }, take: 1 },
            inventory: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ products });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    assertHasRole(session, [
      UserRole.PLATFORM_ADMIN,
      UserRole.SUPPLIER_OWNER,
      UserRole.SUPPLIER_STAFF,
    ]);
    const supplierId = resolveAuthorizedSupplierId(
      session,
      req.nextUrl.searchParams.get("supplierId")
    );

    const body = await req.json();
    const parsed = productCreateSchema.parse(body);

    const baseSlug = slugify(parsed.name) || "product";
    const existingSlug = await prisma.product.count({
      where: { supplierId, slug: { startsWith: baseSlug } },
    });
    const uniqueSlug = existingSlug === 0 ? baseSlug : `${baseSlug}-${existingSlug + 1}`;

    const existingSku = await prisma.productVariant.findUnique({
      where: { supplierId_sku: { supplierId, sku: parsed.sku } },
    });
    if (existingSku) {
      return NextResponse.json(
        { error: `SKU "${parsed.sku}" already exists in your catalogue.` },
        { status: 409 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      let categoryId: string | null = null;
      if (parsed.categoryName) {
        const catSlug = slugify(parsed.categoryName);
        const cat = await tx.productCategory.upsert({
          where: { supplierId_slug: { supplierId, slug: catSlug } },
          update: { name: parsed.categoryName },
          create: { supplierId, name: parsed.categoryName, slug: catSlug },
        });
        categoryId = cat.id;
      }

      let brandId: string | null = null;
      if (parsed.brandName) {
        const brandSlug = slugify(parsed.brandName);
        const brand = await tx.productBrand.upsert({
          where: { supplierId_slug: { supplierId, slug: brandSlug } },
          update: { name: parsed.brandName },
          create: { supplierId, name: parsed.brandName, slug: brandSlug },
        });
        brandId = brand.id;
      }

      const product = await tx.product.create({
        data: {
          supplierId,
          categoryId,
          brandId,
          name: parsed.name,
          slug: uniqueSlug,
          description: parsed.description || null,
          intendedUses: parsed.intendedUses,
          specifications: parsed.specifications as Record<string, never>,
          imageUrl: parsed.imageUrl || null,
          sourceUrl: parsed.sourceUrl || null,
          approvalStatus: parsed.approvalStatus,
          isEnabled: parsed.isEnabled,
        },
      });

      const variant = await tx.productVariant.create({
        data: {
          supplierId,
          productId: product.id,
          sku: parsed.sku,
          name: parsed.variantName,
        },
      });

      const packSize = await tx.productPackSize.create({
        data: {
          supplierId,
          variantId: variant.id,
          label: parsed.packLabel,
          packUnit: parsed.packUnit,
          packQuantity: parsed.packQuantity,
          baseUnit: parsed.baseUnit ?? null,
          baseQuantityPerPack: parsed.baseQuantityPerPack ?? null,
          isConversionVerified: parsed.isConversionVerified,
          allowPartialPack: parsed.allowPartialPack,
          isDefault: true,
        },
      });

      await tx.supplierPrice.create({
        data: {
          supplierId,
          variantId: variant.id,
          packSizeId: packSize.id,
          publishedPrice: parsed.publishedPrice,
          currency: parsed.currency,
        },
      });

      return product;
    });

    if (created.approvalStatus === "APPROVED" && created.isEnabled) {
      await indexProductKnowledgeChunk({ supplierId, productId: created.id });
    }

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "PRODUCT_CREATED",
      resourceType: "Product",
      resourceId: created.id,
      details: { name: created.name, sku: parsed.sku },
    });

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
