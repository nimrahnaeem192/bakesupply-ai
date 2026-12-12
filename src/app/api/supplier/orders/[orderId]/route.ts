import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { applySupplierOrderStatus } from "@/lib/services/purchasing";
import { orderStatusUpdateSchema } from "@/lib/validation/schemas";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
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
    const { orderId } = await context.params;

    const existing = await prisma.order.findUnique({ where: { id: orderId } });
    assertRecordBelongsToTenant(existing, supplierId, "Order");

    const body = await req.json();
    const parsed = orderStatusUpdateSchema.parse(body);

    const updated = await applySupplierOrderStatus({
      supplierId,
      orderId,
      nextStatus: parsed.status,
      confirmedTotal: parsed.confirmedTotal,
      notes: parsed.notes,
      actorUserId: session.userId,
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "ORDER_STATUS_UPDATED",
      resourceType: "Order",
      resourceId: updated.id,
      details: { status: updated.status },
    });

    return NextResponse.json({ order: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
