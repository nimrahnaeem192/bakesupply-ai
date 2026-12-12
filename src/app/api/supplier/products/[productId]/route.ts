import { NextRequest, NextResponse } from "next/server";
import { ProductApprovalStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { indexProductKnowledgeChunk } from "@/lib/services/retrieval";
import { productReviewSchema } from "@/lib/validation/schemas";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ productId: string }> }
) {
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
    const { productId } = await context.params;

    const rawExisting = await prisma.product.findUnique({
      where: { id: productId },
      include: { variants: { take: 1 } },
    });
    const existing = assertRecordBelongsToTenant(rawExisting, supplierId, "Product");

    const body = await req.json();
    const parsed = productReviewSchema.parse(body);

    const updated = await prisma.product.update({
      where: { id: productId },
      data: {
        approvalStatus: parsed.approvalStatus,
        isEnabled:
          parsed.isEnabled !== undefined
            ? parsed.isEnabled
            : parsed.approvalStatus === ProductApprovalStatus.APPROVED,
        reviewNotes: parsed.reviewNotes ?? existing.reviewNotes,
        reviewedById: session.userId,
        reviewedAt: new Date(),
        ...(parsed.name ? { name: parsed.name } : {}),
        ...(parsed.description !== undefined ? { description: parsed.description } : {}),
      },
    });

    if (parsed.publishedPrice !== undefined && existing.variants[0]) {
      await prisma.supplierPrice.updateMany({
        where: { supplierId, variantId: existing.variants[0].id, isActive: true },
        data: { isActive: false },
      });
      await prisma.supplierPrice.create({
        data: {
          supplierId,
          variantId: existing.variants[0].id,
          publishedPrice: parsed.publishedPrice,
        },
      });
    }

    if (updated.approvalStatus === ProductApprovalStatus.APPROVED && updated.isEnabled) {
      await indexProductKnowledgeChunk({ supplierId, productId: updated.id });
    }

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "PRODUCT_REVIEWED",
      resourceType: "Product",
      resourceId: updated.id,
      details: { approvalStatus: updated.approvalStatus, isEnabled: updated.isEnabled },
    });

    return NextResponse.json({ product: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ productId: string }> }
) {
  try {
    const session = await requireSession();
    assertHasRole(session, [UserRole.PLATFORM_ADMIN, UserRole.SUPPLIER_OWNER]);
    const supplierId = resolveAuthorizedSupplierId(
      session,
      req.nextUrl.searchParams.get("supplierId"),
      { requireOwner: true }
    );
    const { productId } = await context.params;

    const existing = await prisma.product.findUnique({ where: { id: productId } });
    assertRecordBelongsToTenant(existing, supplierId, "Product");

    await prisma.product.delete({ where: { id: productId } });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "PRODUCT_DELETED",
      resourceType: "Product",
      resourceId: productId,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
