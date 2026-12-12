import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { hashPassword } from "@/lib/security/password";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { businessSettingsSchema, staffInviteSchema } from "@/lib/validation/schemas";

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

    const [supplier, memberships] = await Promise.all([
      prisma.supplier.findUnique({ where: { id: supplierId } }),
      prisma.supplierMembership.findMany({
        where: { supplierId },
        include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } } },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return NextResponse.json({ supplier, memberships });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireSession();
    assertHasRole(session, [UserRole.PLATFORM_ADMIN, UserRole.SUPPLIER_OWNER]);
    const supplierId = resolveAuthorizedSupplierId(
      session,
      req.nextUrl.searchParams.get("supplierId"),
      { requireOwner: true }
    );

    const body = await req.json();
    const parsed = businessSettingsSchema.parse(body);

    let normalizedWebsite: string | null = null;
    if (parsed.websiteUrl && parsed.websiteUrl.trim() !== "") {
      const ssrf = await validateSafeExternalUrl(parsed.websiteUrl, { skipDnsLookup: true });
      if (!ssrf.valid || !ssrf.normalizedUrl) {
        return NextResponse.json(
          { error: `Invalid website URL: ${ssrf.reason}` },
          { status: 400 }
        );
      }
      normalizedWebsite = ssrf.normalizedUrl;
    }

    const updated = await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        businessName: parsed.businessName,
        ownerName: parsed.ownerName,
        contactEmail: parsed.contactEmail,
        contactPhone: parsed.contactPhone || null,
        description: parsed.description || null,
        websiteUrl: normalizedWebsite,
        logoUrl: parsed.logoUrl || null,
        addressLine1: parsed.addressLine1 || null,
        city: parsed.city || null,
        country: parsed.country || null,
        postalCode: parsed.postalCode || null,
        ...(parsed.brandAccentColor ? { brandAccentColor: parsed.brandAccentColor } : {}),
      },
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "BUSINESS_SETTINGS_UPDATED",
      resourceType: "Supplier",
      resourceId: supplierId,
    });

    return NextResponse.json({ supplier: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    assertHasRole(session, [UserRole.PLATFORM_ADMIN, UserRole.SUPPLIER_OWNER]);
    const supplierId = resolveAuthorizedSupplierId(
      session,
      req.nextUrl.searchParams.get("supplierId"),
      { requireOwner: true }
    );

    const body = await req.json();
    const parsed = staffInviteSchema.parse(body);
    const email = parsed.email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "User with this email already exists." },
        { status: 409 }
      );
    }

    const role = parsed.role === "SUPPLIER_OWNER" ? UserRole.SUPPLIER_OWNER : UserRole.SUPPLIER_STAFF;

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          name: parsed.name,
          passwordHash: hashPassword(parsed.password),
          role,
        },
      });
      const membership = await tx.supplierMembership.create({
        data: {
          supplierId,
          userId: user.id,
          role,
        },
      });
      return { user, membership };
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "STAFF_ADDED",
      resourceType: "SupplierMembership",
      resourceId: created.membership.id,
      details: { email, role },
    });

    return NextResponse.json(
      {
        membership: {
          id: created.membership.id,
          role: created.membership.role,
          user: {
            id: created.user.id,
            name: created.user.name,
            email: created.user.email,
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
