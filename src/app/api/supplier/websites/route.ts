import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { websiteCreateSchema } from "@/lib/validation/schemas";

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

    const websites = await prisma.website.findMany({
      where: { supplierId },
      include: {
        _count: { select: { crawlJobs: true, webPages: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ websites });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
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

    const body = await req.json();
    const parsed = websiteCreateSchema.parse(body);

    const ssrf = await validateSafeExternalUrl(parsed.url, { skipDnsLookup: true });
    if (!ssrf.valid || !ssrf.normalizedUrl || !ssrf.hostname) {
      return NextResponse.json(
        { error: `URL rejected by SSRF validation: ${ssrf.reason}` },
        { status: 400 }
      );
    }

    const website = await prisma.website.upsert({
      where: { supplierId_url: { supplierId, url: ssrf.normalizedUrl } },
      update: {},
      create: {
        supplierId,
        url: ssrf.normalizedUrl,
        domain: ssrf.hostname,
      },
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "WEBSITE_SOURCE_ADDED",
      resourceType: "Website",
      resourceId: website.id,
      details: { url: website.url },
    });

    return NextResponse.json({ website }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
