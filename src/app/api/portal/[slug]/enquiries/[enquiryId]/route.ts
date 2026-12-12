import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  assertTenantAccess,
  requireSession,
  SecurityError,
} from "@/lib/security/tenant";
import { handleApiError } from "@/lib/security/http";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string; enquiryId: string }> }
) {
  try {
    const { slug, enquiryId } = await context.params;
    const session = await requireSession();
    assertHasRole(session, [UserRole.BAKERY_CUSTOMER, UserRole.SUPPLIER_OWNER, UserRole.SUPPLIER_STAFF]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    assertTenantAccess(session, supplier.id, { allowCustomer: true });

    const enquiry = assertRecordBelongsToTenant(
      await prisma.enquiry.findUnique({
        where: { id: enquiryId },
        include: { lineItems: true, customer: true },
      }),
      supplier.id,
      "Enquiry"
    );

    if (session.role === UserRole.BAKERY_CUSTOMER) {
      const profile = session.customerProfiles.find((c) => c.supplierId === supplier.id);
      if (!profile || enquiry.customerId !== profile.id) {
        throw new SecurityError("Customers may only view their own enquiries.", 403, "TENANT_ISOLATION_VIOLATION");
      }
    }

    return NextResponse.json({ enquiry });
  } catch (error) {
    return handleApiError(error);
  }
}
