import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import {
  assertHasRole,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { syncSupplierInventoryFromApi } from "@/lib/services/inventory";
import { inventoryApiSyncSchema } from "@/lib/validation/schemas";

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
    const parsed = inventoryApiSyncSchema.parse(body);

    const result = await syncSupplierInventoryFromApi({
      supplierId,
      actorUserId: session.userId,
      inventoryApiUrl: parsed.inventoryApiUrl,
      inventoryApiAuthHeader: parsed.inventoryApiAuthHeader || undefined,
      dryRun: parsed.dryRun,
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "INVENTORY_API_SYNC",
      resourceType: "Inventory",
      details: {
        dryRun: parsed.dryRun,
        matchedCount: result.matchedCount,
        unmatchedCount: result.unmatchedSkus.length,
      },
    });

    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
