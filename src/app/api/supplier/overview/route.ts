import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { handleApiError } from "@/lib/security/http";
import { computeStockFreshness } from "@/lib/services/inventory";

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

    const [
      supplier,
      totalProducts,
      approvedProducts,
      pendingReviewProducts,
      totalCustomers,
      totalEnquiries,
      pendingEnquiries,
      totalOrders,
      confirmedOrders,
      inventories,
      recentOrders,
      recentEvents,
      enquiryLines,
      orderLines,
    ] = await Promise.all([
      prisma.supplier.findUnique({ where: { id: supplierId } }),
      prisma.product.count({ where: { supplierId } }),
      prisma.product.count({ where: { supplierId, approvalStatus: "APPROVED", isEnabled: true } }),
      prisma.product.count({ where: { supplierId, approvalStatus: "PENDING_REVIEW" } }),
      prisma.bakeryCustomer.count({ where: { supplierId } }),
      prisma.enquiry.count({ where: { supplierId } }),
      prisma.enquiry.count({ where: { supplierId, status: "SUBMITTED" } }),
      prisma.order.count({ where: { supplierId } }),
      prisma.order.count({ where: { supplierId, status: "CONFIRMED" } }),
      prisma.inventory.findMany({
        where: { supplierId },
        include: { variant: { include: { product: { select: { name: true } } } } },
      }),
      prisma.order.findMany({
        where: { supplierId },
        orderBy: { createdAt: "desc" },
        take: 14,
        select: { id: true, orderNumber: true, status: true, estimatedTotal: true, createdAt: true },
      }),
      prisma.analyticsEvent.findMany({
        where: { supplierId, eventType: "CHAT_INTERACTION" },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.enquiryLineItem.findMany({
        where: { supplierId },
        select: { productName: true, sku: true, quantityPacks: true },
      }),
      prisma.orderItem.findMany({
        where: { supplierId },
        select: { productName: true, sku: true, quantityPacks: true },
      }),
    ]);

    const purchasingRules = (supplier?.purchasingRules ?? {}) as { staleAfterHours?: number };
    const staleAfterHours = purchasingRules.staleAfterHours ?? 72;

    const lowStockAlerts = inventories
      .filter((inv) => {
        const net = Number(inv.availableQty) - Number(inv.reservedQty);
        return net <= Number(inv.reorderThreshold);
      })
      .map((inv) => ({
        sku: inv.sku,
        productName: inv.variant.product.name,
        availableQty: inv.availableQty.toString(),
        reorderThreshold: inv.reorderThreshold.toString(),
        unit: inv.unit,
        freshness: computeStockFreshness(inv.freshness, inv.lastUpdatedAt, staleAfterHours),
      }));

    // Real persisted query aggregation (no fabricated analytics)
    const intentCounts = new Map<string, number>();
    for (const ev of recentEvents) {
      const payload = ev.payload as { intent?: string };
      const key = payload?.intent || "OTHER";
      intentCounts.set(key, (intentCounts.get(key) ?? 0) + 1);
    }

    const orderTrendMap = new Map<string, { date: string; orders: number; estimatedValue: number }>();
    for (const o of recentOrders) {
      const day = o.createdAt.toISOString().slice(0, 10);
      const curr = orderTrendMap.get(day) ?? { date: day, orders: 0, estimatedValue: 0 };
      curr.orders += 1;
      curr.estimatedValue += Number(o.estimatedTotal);
      orderTrendMap.set(day, curr);
    }

    const demandMap = new Map<string, { productName: string; sku: string; requestedPacks: number }>();
    for (const line of [...enquiryLines, ...orderLines]) {
      const curr = demandMap.get(line.sku) ?? {
        productName: line.productName,
        sku: line.sku,
        requestedPacks: 0,
      };
      curr.requestedPacks += line.quantityPacks;
      demandMap.set(line.sku, curr);
    }
    const productDemand = Array.from(demandMap.values())
      .sort((a, b) => b.requestedPacks - a.requestedPacks)
      .slice(0, 12);

    return NextResponse.json({
      supplier: supplier
        ? {
            id: supplier.id,
            slug: supplier.slug,
            businessName: supplier.businessName,
            chatbotName: supplier.chatbotName,
          }
        : null,
      metrics: {
        totalProducts,
        approvedProducts,
        pendingReviewProducts,
        totalCustomers,
        totalEnquiries,
        pendingEnquiries,
        totalOrders,
        confirmedOrders,
        lowStockCount: lowStockAlerts.length,
        totalChatInteractions: recentEvents.length,
      },
      lowStockAlerts,
      orderTrends: Array.from(orderTrendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      chatIntentBreakdown: Array.from(intentCounts.entries()).map(([intent, count]) => ({
        intent,
        count,
      })),
      productDemand,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
