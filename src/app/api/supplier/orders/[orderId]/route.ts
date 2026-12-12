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

    const updated = await prisma.order.update({
      where: { id: orderId },
      data: {
        status: parsed.status,
        ...(parsed.confirmedTotal !== undefined ? { confirmedTotal: parsed.confirmedTotal } : {}),
        ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
        ...(parsed.status === "CONFIRMED" ? { supplierConfirmedAt: new Date() } : {}),
      },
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
