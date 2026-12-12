import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertTenantAccess,
  requireSession,
  SecurityError,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { createOrderFromEnquiry } from "@/lib/services/purchasing";
import { orderCreateFromEnquirySchema } from "@/lib/validation/schemas";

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

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const session = await requireSession();
    assertHasRole(session, [UserRole.BAKERY_CUSTOMER]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    assertTenantAccess(session, supplier.id, { allowCustomer: true });

    const customer = session.customerProfiles.find((c) => c.supplierId === supplier.id);
    if (!customer) {
      throw new SecurityError("Customer profile required.", 403, "CUSTOMER_REQUIRED");
    }

    const parsed = orderCreateFromEnquirySchema.parse(await req.json());
    const order = await createOrderFromEnquiry({
      supplierId: supplier.id,
      customerId: customer.id,
      enquiryId: parsed.enquiryId,
      customerConfirmed: parsed.customerConfirmed,
      actorUserId: session.userId,
      approvalIp: req.headers.get("x-forwarded-for"),
      reserveStock: parsed.reserveStock,
    });

    await recordAuditLog({
      supplierId: supplier.id,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "ORDER_CREATED_FROM_ENQUIRY",
      resourceType: "Order",
      resourceId: order.id,
      details: { orderNumber: order.orderNumber, enquiryId: parsed.enquiryId },
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
