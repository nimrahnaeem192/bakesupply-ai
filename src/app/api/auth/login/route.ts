import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/security/password";
import { createUserSession, setSessionCookie } from "@/lib/security/session";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { loginSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: parsed.email.toLowerCase().trim() },
      include: {
        memberships: {
          where: { isActive: true },
          include: { supplier: true },
        },
        customerProfiles: {
          where: { isActive: true },
          include: { supplier: true },
        },
      },
    });

    if (!user || !user.isActive || !verifyPassword(parsed.password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password", code: "INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    let activeSupplierId: string | null = null;
    if (parsed.supplierSlug) {
      if (user.role === UserRole.BAKERY_CUSTOMER) {
        const cust = user.customerProfiles.find((c) => c.supplier.slug === parsed.supplierSlug);
        if (!cust) {
          return NextResponse.json(
            {
              error: "Customer account is not registered with this supplier workspace.",
              code: "TENANT_ISOLATION_VIOLATION",
            },
            { status: 403 }
          );
        }
        activeSupplierId = cust.supplierId;
      } else {
        const mem = user.memberships.find((m) => m.supplier.slug === parsed.supplierSlug);
        if (mem) activeSupplierId = mem.supplierId;
      }
    } else {
      activeSupplierId =
        user.memberships[0]?.supplierId ?? user.customerProfiles[0]?.supplierId ?? null;
    }

    const { rawToken, expiresAt } = await createUserSession({
      userId: user.id,
      role: user.role,
      activeSupplierId,
      ipAddress: req.headers.get("x-forwarded-for") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    await setSessionCookie(rawToken, expiresAt);

    await recordAuditLog({
      supplierId: activeSupplierId,
      actorUserId: user.id,
      actorRole: user.role,
      action: "USER_LOGIN",
      resourceType: "Session",
      details: { email: user.email },
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        activeSupplierId,
        memberships: user.memberships.map((m) => ({
          supplierId: m.supplierId,
          slug: m.supplier.slug,
          businessName: m.supplier.businessName,
          role: m.role,
        })),
        customerProfiles: user.customerProfiles.map((c) => ({
          id: c.id,
          supplierId: c.supplierId,
          slug: c.supplier.slug,
          bakeryName: c.bakeryName,
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
