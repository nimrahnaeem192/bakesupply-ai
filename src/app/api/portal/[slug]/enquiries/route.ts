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
import { createTenantEnquiry } from "@/lib/services/purchasing";
import { enquiryCreateSchema } from "@/lib/validation/schemas";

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

    const enquiries = await prisma.enquiry.findMany({
      where: {
        supplierId: supplier.id,
        ...(session.role === UserRole.BAKERY_CUSTOMER && customerProfile
          ? { customerId: customerProfile.id }
          : {}),
      },
      include: { lineItems: true },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ enquiries });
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
    assertHasRole(session, [UserRole.BAKERY_CUSTOMER, UserRole.SUPPLIER_OWNER, UserRole.SUPPLIER_STAFF]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });

    assertTenantAccess(session, supplier.id, { allowCustomer: true });

    const customer = session.customerProfiles.find((c) => c.supplierId === supplier.id);
    if (!customer) {
      throw new SecurityError(
        "You must register as a bakery customer with this supplier to submit enquiries.",
        403,
        "CUSTOMER_REQUIRED"
      );
    }

    const body = await req.json();
    const parsed = enquiryCreateSchema.parse({ ...body, supplierSlug: slug });

    const enquiry = await createTenantEnquiry({
      supplierId: supplier.id,
      customerId: customer.id,
      conversationId: parsed.conversationId,
      deliveryRequirements: parsed.deliveryRequirements,
      notes: parsed.notes,
      customerConfirmed: parsed.customerConfirmed,
      items: parsed.items,
    });

    await recordAuditLog({
      supplierId: supplier.id,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "ENQUIRY_SUBMITTED",
      resourceType: "Enquiry",
      resourceId: enquiry.id,
      details: { enquiryNumber: enquiry.enquiryNumber, itemCount: parsed.items.length },
    });

    return NextResponse.json({ enquiry }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
