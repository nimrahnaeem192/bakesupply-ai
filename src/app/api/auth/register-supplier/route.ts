import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/security/password";
import { createUserSession, setSessionCookie } from "@/lib/security/session";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { supplierOnboardingSchema } from "@/lib/validation/schemas";
import { slugify } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = supplierOnboardingSchema.parse(body);
    const email = parsed.email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists.", code: "EMAIL_EXISTS" },
        { status: 409 }
      );
    }

    let validatedWebsiteUrl: string | null = null;
    let validatedDomain: string | null = null;
    if (parsed.websiteUrl && parsed.websiteUrl.trim() !== "") {
      const ssrf = await validateSafeExternalUrl(parsed.websiteUrl, { skipDnsLookup: true });
      if (!ssrf.valid || !ssrf.normalizedUrl || !ssrf.hostname) {
        return NextResponse.json(
          { error: `Invalid website URL: ${ssrf.reason}`, code: "INVALID_URL" },
          { status: 400 }
        );
      }
      validatedWebsiteUrl = ssrf.normalizedUrl;
      validatedDomain = ssrf.hostname;
    }

    const baseSlug = slugify(parsed.businessName) || "supplier";
    const existingSlugCount = await prisma.supplier.count({
      where: { slug: { startsWith: baseSlug } },
    });
    const uniqueSlug =
      existingSlugCount === 0 ? baseSlug : `${baseSlug}-${existingSlugCount + 1}`;

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          name: parsed.ownerName,
          phone: parsed.contactPhone || null,
          passwordHash: hashPassword(parsed.password),
          role: UserRole.SUPPLIER_OWNER,
        },
      });

      const supplier = await tx.supplier.create({
        data: {
          slug: uniqueSlug,
          businessName: parsed.businessName,
          ownerName: parsed.ownerName,
          contactEmail: email,
          contactPhone: parsed.contactPhone || null,
          description: parsed.description || null,
          websiteUrl: validatedWebsiteUrl,
          logoUrl: parsed.logoUrl || null,
          addressLine1: parsed.addressLine1 || null,
          city: parsed.city || null,
          country: parsed.country || null,
          postalCode: parsed.postalCode || null,
          chatbotName: parsed.chatbotName || "BakeSupply Assistant",
          chatbotGreeting:
            parsed.chatbotGreeting ||
            "Welcome! Ask me about our bakery ingredients, pack sizes, prices, or recipes.",
          chatbotInstructions: parsed.chatbotInstructions || null,
        },
      });

      await tx.supplierMembership.create({
        data: {
          supplierId: supplier.id,
          userId: user.id,
          role: UserRole.SUPPLIER_OWNER,
        },
      });

      if (validatedWebsiteUrl && validatedDomain) {
        await tx.website.create({
          data: {
            supplierId: supplier.id,
            url: validatedWebsiteUrl,
            domain: validatedDomain,
          },
        });
      }

      return { user, supplier };
    });

    const { rawToken, expiresAt } = await createUserSession({
      userId: result.user.id,
      role: UserRole.SUPPLIER_OWNER,
      activeSupplierId: result.supplier.id,
      ipAddress: req.headers.get("x-forwarded-for") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    await setSessionCookie(rawToken, expiresAt);

    await recordAuditLog({
      supplierId: result.supplier.id,
      actorUserId: result.user.id,
      actorRole: UserRole.SUPPLIER_OWNER,
      action: "SUPPLIER_REGISTERED",
      resourceType: "Supplier",
      resourceId: result.supplier.id,
      details: { businessName: result.supplier.businessName, slug: result.supplier.slug },
    });

    return NextResponse.json(
      {
        supplier: {
          id: result.supplier.id,
          slug: result.supplier.slug,
          businessName: result.supplier.businessName,
        },
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          role: result.user.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
