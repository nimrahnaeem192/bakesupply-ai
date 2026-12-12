import { NextRequest, NextResponse } from "next/server";
import { EnquiryStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { quoteEnquiry } from "@/lib/services/purchasing";
import { enquiryStatusUpdateSchema } from "@/lib/validation/schemas";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ enquiryId: string }> }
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
    const { enquiryId } = await context.params;

    const existing = await prisma.enquiry.findUnique({ where: { id: enquiryId } });
    assertRecordBelongsToTenant(existing, supplierId, "Enquiry");

    const body = await req.json();
    const parsed = enquiryStatusUpdateSchema.parse(body);

    let updated;
    if (parsed.status === EnquiryStatus.QUOTED) {
      updated = await quoteEnquiry({
        supplierId,
        enquiryId,
        quotedByUserId: session.userId,
        quotationNotes: parsed.quotationNotes ?? parsed.notes,
        quotedTotal: parsed.quotedTotal,
        lineQuotes: parsed.lineQuotes,
      });
    } else {
      updated = await prisma.enquiry.update({
        where: { id: enquiryId },
        data: {
          status: parsed.status,
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.status === EnquiryStatus.REJECTED
            ? { rejectedAt: new Date(), rejectionReason: parsed.rejectionReason ?? parsed.notes }
            : {}),
        },
        include: { lineItems: true, customer: true },
      });
    }

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "ENQUIRY_STATUS_UPDATED",
      resourceType: "Enquiry",
      resourceId: updated.id,
      details: { status: updated.status },
    });

    return NextResponse.json({ enquiry: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
