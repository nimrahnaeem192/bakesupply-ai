import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/security/password";
import { createUserSession, setSessionCookie } from "@/lib/security/session";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { customerRegisterSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = customerRegisterSchema.parse(body);
    const email = parsed.email.toLowerCase().trim();

    const supplier = await prisma.supplier.findUnique({
      where: { slug: parsed.supplierSlug },
    });
    if (!supplier) {
      return NextResponse.json(
        { error: "Supplier workspace not found.", code: "SUPPLIER_NOT_FOUND" },
        { status: 404 }
      );
    }

    const existingCustomer = await prisma.bakeryCustomer.findUnique({
      where: { supplierId_email: { supplierId: supplier.id, email } },
    });
    if (existingCustomer) {
      return NextResponse.json(
        { error: "A customer account already exists for this supplier.", code: "CUSTOMER_EXISTS" },
        { status: 409 }
      );
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser && existingUser.role !== UserRole.BAKERY_CUSTOMER) {
      return NextResponse.json(
        { error: "Email is already registered as a supplier/admin account.", code: "EMAIL_EXISTS" },
        { status: 409 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const user =
        existingUser ??
        (await tx.user.create({
          data: {
            email,
            name: parsed.contactName,
            phone: parsed.phone || null,
            passwordHash: hashPassword(parsed.password),
            role: UserRole.BAKERY_CUSTOMER,
          },
        }));

      const customer = await tx.bakeryCustomer.create({
        data: {
          supplierId: supplier.id,
          userId: user.id,
          bakeryName: parsed.bakeryName,
          contactName: parsed.contactName,
          email,
          phone: parsed.phone || null,
          deliveryAddress: parsed.deliveryAddress || null,
        },
      });

      return { user, customer };
    });

    const { rawToken, expiresAt } = await createUserSession({
      userId: result.user.id,
      role: UserRole.BAKERY_CUSTOMER,
      activeSupplierId: supplier.id,
      ipAddress: req.headers.get("x-forwarded-for") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    await setSessionCookie(rawToken, expiresAt);

    await recordAuditLog({
      supplierId: supplier.id,
      actorUserId: result.user.id,
      actorRole: UserRole.BAKERY_CUSTOMER,
      action: "CUSTOMER_REGISTERED",
      resourceType: "BakeryCustomer",
      resourceId: result.customer.id,
      details: { bakeryName: result.customer.bakeryName },
    });

    return NextResponse.json(
      {
        customer: {
          id: result.customer.id,
          supplierId: supplier.id,
          bakeryName: result.customer.bakeryName,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
