import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertTenantAccess,
  requireSession,
} from "@/lib/security/tenant";
import { handleApiError } from "@/lib/security/http";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const session = await requireSession();
    assertHasRole(session, [UserRole.BAKERY_CUSTOMER, UserRole.SUPPLIER_OWNER, UserRole.SUPPLIER_STAFF]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });

    assertTenantAccess(session, supplier.id, { allowCustomer: true });
    const customerProfile = session.customerProfiles.find((c) => c.supplierId === supplier.id);

    const orders = await prisma.order.findMany({
      where: {
        supplierId: supplier.id,
        ...(session.role === UserRole.BAKERY_CUSTOMER && customerProfile
          ? { customerId: customerProfile.id }
          : {}),
      },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ orders });
  } catch (error) {
    return handleApiError(error);
  }
}
