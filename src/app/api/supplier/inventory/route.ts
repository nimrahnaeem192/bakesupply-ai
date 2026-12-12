import { NextRequest, NextResponse } from "next/server";
import { InventorySourceType, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { applyInventoryRows, computeStockFreshness } from "@/lib/services/inventory";
import { manualInventorySchema } from "@/lib/validation/schemas";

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

    const [supplier, variants, inventories, movements] = await Promise.all([
      prisma.supplier.findUnique({
        where: { id: supplierId },
        select: {
          inventoryApiUrl: true,
          inventoryApiSyncStatus: true,
          inventoryApiLastSyncAt: true,
          purchasingRules: true,
        },
      }),
      prisma.productVariant.findMany({
        where: { supplierId },
        include: { product: { select: { name: true, approvalStatus: true, isEnabled: true } } },
        orderBy: { sku: "asc" },
      }),
      prisma.inventory.findMany({
        where: { supplierId },
        include: {
          variant: {
            include: {
              product: { select: { id: true, name: true, approvalStatus: true, isEnabled: true } },
            },
          },
        },
        orderBy: { lastUpdatedAt: "desc" },
      }),
      prisma.inventoryMovement.findMany({
        where: { supplierId },
        include: { variant: { select: { sku: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const rules = (supplier?.purchasingRules ?? {}) as { staleAfterHours?: number };
    const staleAfterHours = rules.staleAfterHours ?? 72;

    const enrichedInventories = inventories.map((inv) => ({
      ...inv,
      computedFreshness: computeStockFreshness(inv.freshness, inv.lastUpdatedAt, staleAfterHours),
    }));

    return NextResponse.json({
      apiConfig: {
        inventoryApiUrl: supplier?.inventoryApiUrl ?? "",
        inventoryApiSyncStatus: supplier?.inventoryApiSyncStatus ?? "NOT_CONFIGURED",
        inventoryApiLastSyncAt: supplier?.inventoryApiLastSyncAt ?? null,
      },
      variants,
      inventories: enrichedInventories,
      movements,
    });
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
    const parsed = manualInventorySchema.parse(body);

    const rawVariant = await prisma.productVariant.findUnique({
      where: { id: parsed.variantId },
    });
    const variant = assertRecordBelongsToTenant(rawVariant, supplierId, "ProductVariant");

    const summary = await applyInventoryRows({
      supplierId,
      actorUserId: session.userId,
      source: InventorySourceType.MANUAL,
      rows: [
        {
          variantId: variant.id,
          sku: variant.sku,
          availableQty: parsed.availableQty,
          reservedQty: parsed.reservedQty,
          incomingQty: parsed.incomingQty,
          reorderThreshold: parsed.reorderThreshold,
          unit: parsed.unit,
          freshness: parsed.freshness,
        },
      ],
      reason: parsed.notes || "Manual supplier dashboard update",
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "INVENTORY_MANUAL_UPDATE",
      resourceType: "Inventory",
      resourceId: variant.id,
      details: { sku: variant.sku, availableQty: parsed.availableQty, unit: parsed.unit },
    });

    return NextResponse.json({ success: true, summary });
  } catch (error) {
    return handleApiError(error);
  }
}
