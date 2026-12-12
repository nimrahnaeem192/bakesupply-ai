import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { executeSupplierCrawlJob, isOlostepLiveConfigured } from "@/lib/services/olostep";
import { crawlJobTriggerSchema } from "@/lib/validation/schemas";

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

    const [jobs, pages] = await Promise.all([
      prisma.crawlJob.findMany({
        where: { supplierId },
        include: { website: { select: { url: true, domain: true } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.webPage.findMany({
        where: { supplierId },
        orderBy: { extractedAt: "desc" },
        take: 30,
        select: {
          id: true,
          url: true,
          title: true,
          httpStatus: true,
          crawlStatus: true,
          extractedAt: true,
        },
      }),
    ]);

    return NextResponse.json({
      olostepMode: isOlostepLiveConfigured() ? "LIVE" : "MOCK_ADAPTER",
      jobs,
      pages,
    });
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
    const parsed = crawlJobTriggerSchema.parse(body);

    const rawWebsite = await prisma.website.findUnique({
      where: { id: parsed.websiteId },
    });
    const website = assertRecordBelongsToTenant(rawWebsite, supplierId, "Website");

    const job = await executeSupplierCrawlJob({
      supplierId,
      websiteId: website.id,
      mode: parsed.mode,
      maxPages: parsed.maxPages,
      maxDepth: parsed.maxDepth,
      includeUrls: parsed.includeUrls,
      excludeUrls: parsed.excludeUrls,
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "OLOSTEP_CRAWL_EXECUTED",
      resourceType: "CrawlJob",
      resourceId: job.id,
      details: {
        mode: job.mode,
        isMock: job.isMock,
        productsExtracted: job.productsExtracted,
        duplicatesSkipped: job.duplicatesSkipped,
      },
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
