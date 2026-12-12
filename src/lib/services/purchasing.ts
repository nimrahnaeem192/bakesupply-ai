import { EnquiryStatus, OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SecurityError } from "@/lib/security/tenant";
import { determineAvailabilityLabel } from "@/lib/services/chatbot";
import { moneyAdd, moneyMul, roundMoney } from "@/lib/services/money";
import {
  releaseReservationsForOrder,
  reserveVerifiedStock,
} from "@/lib/services/reservations";

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_SUPPLIER_CONFIRMATION: [
    OrderStatus.CONFIRMED,
    OrderStatus.REJECTED,
    OrderStatus.CANCELLED,
  ],
  CONFIRMED: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  PREPARING: [OrderStatus.DISPATCHED, OrderStatus.CANCELLED],
  DISPATCHED: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
  DELIVERED: [],
  REJECTED: [],
  CANCELLED: [],
};

export function assertOrderTransition(from: OrderStatus, to: OrderStatus) {
  if (!ORDER_TRANSITIONS[from].includes(to)) {
    throw new SecurityError(
      `Invalid order status transition from ${from} to ${to}.`,
      400,
      "INVALID_STATUS_TRANSITION"
    );
  }
}

export interface EnquiryItemInput {
  variantId: string;
  packSizeId?: string | null;
  quantityPacks: number;
  requestedQty?: number;
  requestedUnit?: string;
  customerAcceptedSubstitution?: boolean;
}

export async function createTenantEnquiry(params: {
  supplierId: string;
  customerId: string;
  conversationId?: string | null;
  deliveryRequirements?: string | null;
  notes?: string | null;
  customerConfirmed: boolean;
  items: EnquiryItemInput[];
}) {
  if (!params.customerConfirmed) {
    throw new SecurityError(
      "Customer confirmation is required before submitting an enquiry.",
      400,
      "CONFIRMATION_REQUIRED"
    );
  }
  if (params.items.length === 0) {
    throw new SecurityError("At least one enquiry line is required.", 400, "EMPTY_ENQUIRY");
  }

  const supplier = await prisma.supplier.findUnique({ where: { id: params.supplierId } });
  const staleAfterHours =
    ((supplier?.purchasingRules ?? {}) as { staleAfterHours?: number }).staleAfterHours ?? 72;

  const lineItems: Array<Prisma.EnquiryLineItemUncheckedCreateWithoutEnquiryInput> = [];
  const jsonItems: unknown[] = [];
  let estimatedTotal = roundMoney(0);

  for (const item of params.items) {
    const variant = await prisma.productVariant.findFirst({
      where: { id: item.variantId, supplierId: params.supplierId },
      include: {
        product: true,
        packSizes: true,
        supplierPrices: { where: { isActive: true }, orderBy: { createdAt: "desc" }, take: 1 },
        inventory: true,
      },
    });
    if (!variant || variant.supplierId !== params.supplierId) {
      throw new SecurityError("Product variant is not in this supplier catalogue.", 403, "TENANT_ISOLATION_VIOLATION");
    }
    if (!variant.product.isEnabled || variant.product.approvalStatus !== "APPROVED") {
      throw new SecurityError("Only approved catalogue products can be requested.", 400, "PRODUCT_NOT_APPROVED");
    }

    const pack =
      (item.packSizeId ? variant.packSizes.find((p) => p.id === item.packSizeId) : null) ??
      variant.packSizes[0];
    const unitPrice = roundMoney(variant.supplierPrices[0]?.publishedPrice?.toString() ?? "0");
    const lineTotal = moneyMul(unitPrice, item.quantityPacks);
    estimatedTotal = moneyAdd(estimatedTotal, lineTotal);

    const availabilityStatus = determineAvailabilityLabel(
      variant.inventory
        ? {
            availableQty: variant.inventory.availableQty.toString(),
            reservedQty: variant.inventory.reservedQty.toString(),
            incomingQty: variant.inventory.incomingQty.toString(),
            reorderThreshold: variant.inventory.reorderThreshold.toString(),
            unit: variant.inventory.unit,
            source: variant.inventory.source,
            freshness: variant.inventory.freshness,
            lastUpdatedAt: variant.inventory.lastUpdatedAt,
          }
        : null,
      staleAfterHours
    );

    const jsonItem = {
      variantId: variant.id,
      packSizeId: pack?.id ?? null,
      sku: variant.sku,
      productName: variant.product.name,
      packLabel: pack?.label ?? variant.name,
      quantityPacks: item.quantityPacks,
      requestedQty: item.requestedQty ?? null,
      requestedUnit: item.requestedUnit ?? null,
      publishedPrice: unitPrice.toNumber(),
      lineTotal: lineTotal.toNumber(),
      priceKind: "PUBLISHED_CATALOGUE",
      availabilityStatus,
      customerAcceptedSubstitution: item.customerAcceptedSubstitution ?? false,
    };
    jsonItems.push(jsonItem);
    lineItems.push({
      variantId: variant.id,
      packSizeId: pack?.id ?? null,
      productName: variant.product.name,
      sku: variant.sku,
      packLabel: pack?.label ?? variant.name,
      requestedQty: item.requestedQty,
      requestedUnit: item.requestedUnit,
      quantityPacks: item.quantityPacks,
      publishedPrice: unitPrice.toNumber(),
      lineTotal: lineTotal.toNumber(),
      priceKind: "PUBLISHED_CATALOGUE",
      availabilityStatus,
      customerAcceptedSubstitution: item.customerAcceptedSubstitution ?? false,
    });
  }

  const enquiryNumber = `ENQ-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;

  return prisma.enquiry.create({
    data: {
      supplierId: params.supplierId,
      customerId: params.customerId,
      conversationId: params.conversationId ?? null,
      enquiryNumber,
      status: EnquiryStatus.SUBMITTED,
      items: jsonItems as Prisma.InputJsonValue,
      estimatedTotal: estimatedTotal.toNumber(),
      deliveryRequirements: params.deliveryRequirements ?? null,
      notes: params.notes ?? null,
      customerConfirmedAt: new Date(),
      lineItems: { create: lineItems },
    },
    include: { lineItems: true, customer: true },
  });
}

export async function quoteEnquiry(params: {
  supplierId: string;
  enquiryId: string;
  quotedByUserId: string;
  quotationNotes?: string;
  quotedTotal?: number;
  lineQuotes?: Array<{ lineItemId: string; quotedUnitPrice: number }>;
}) {
  const enquiry = await prisma.enquiry.findFirst({
    where: { id: params.enquiryId, supplierId: params.supplierId },
    include: { lineItems: true },
  });
  if (!enquiry) throw new SecurityError("Enquiry not found.", 404, "NOT_FOUND");
  if (enquiry.status === EnquiryStatus.CANCELLED || enquiry.status === EnquiryStatus.REJECTED) {
    throw new SecurityError("Cannot quote a cancelled or rejected enquiry.", 400, "INVALID_STATUS_TRANSITION");
  }

  let quotedTotal = params.quotedTotal !== undefined ? roundMoney(params.quotedTotal) : roundMoney(0);
  if (params.lineQuotes?.length) {
    quotedTotal = roundMoney(0);
    for (const line of enquiry.lineItems) {
      const quote = params.lineQuotes.find((q) => q.lineItemId === line.id);
      const unit = quote ? roundMoney(quote.quotedUnitPrice) : roundMoney(line.publishedPrice.toString());
      const lineTotal = moneyMul(unit, line.quantityPacks);
      quotedTotal = moneyAdd(quotedTotal, lineTotal);
      await prisma.enquiryLineItem.update({
        where: { id: line.id },
        data: {
          quotedUnitPrice: unit.toNumber(),
          lineTotal: lineTotal.toNumber(),
          priceKind: "SUPPLIER_QUOTATION",
        },
      });
    }
  }

  return prisma.enquiry.update({
    where: { id: enquiry.id },
    data: {
      status: EnquiryStatus.QUOTED,
      quotedTotal: quotedTotal.toNumber(),
      quotationNotes: params.quotationNotes,
      quotedAt: new Date(),
      quotedByUserId: params.quotedByUserId,
    },
    include: { lineItems: true, customer: true },
  });
}

export async function createOrderFromEnquiry(params: {
  supplierId: string;
  customerId: string;
  enquiryId: string;
  customerConfirmed: boolean;
  actorUserId?: string;
  approvalIp?: string | null;
  reserveStock?: boolean;
}) {
  if (!params.customerConfirmed) {
    throw new SecurityError(
      "Customer approval is required before creating an order.",
      400,
      "CONFIRMATION_REQUIRED"
    );
  }

  const enquiry = await prisma.enquiry.findFirst({
    where: {
      id: params.enquiryId,
      supplierId: params.supplierId,
      customerId: params.customerId,
    },
    include: { lineItems: true, customer: true, orders: true },
  });
  if (!enquiry) throw new SecurityError("Enquiry not found.", 404, "NOT_FOUND");
  if (enquiry.orders.length > 0) {
    throw new SecurityError("An order already exists for this enquiry.", 409, "DUPLICATE_ORDER");
  }
  const convertibleStatuses: EnquiryStatus[] = [
    EnquiryStatus.QUOTED,
    EnquiryStatus.ACCEPTED,
    EnquiryStatus.SUBMITTED,
  ];
  if (!convertibleStatuses.includes(enquiry.status)) {
    throw new SecurityError("This enquiry cannot be converted to an order.", 400, "INVALID_STATUS_TRANSITION");
  }

  const sourceLines =
    enquiry.lineItems.length > 0
      ? enquiry.lineItems
      : (enquiry.items as Array<{
          variantId: string;
          packSizeId?: string | null;
          sku: string;
          productName: string;
          packLabel: string;
          quantityPacks: number;
          publishedPrice: number;
          lineTotal: number;
          availabilityStatus: string;
        }>);

  let estimatedTotal = roundMoney(0);
  const orderItems: Prisma.OrderItemUncheckedCreateWithoutOrderInput[] = [];
  for (const line of sourceLines) {
    const unitPrice = roundMoney(
      "quotedUnitPrice" in line && line.quotedUnitPrice
        ? line.quotedUnitPrice.toString()
        : "publishedPrice" in line
          ? line.publishedPrice.toString()
          : "0"
    );
    const lineTotal = moneyMul(unitPrice, line.quantityPacks);
    estimatedTotal = moneyAdd(estimatedTotal, lineTotal);
    orderItems.push({
      variantId: line.variantId,
      packSizeId: line.packSizeId ?? null,
      productName: line.productName,
      sku: line.sku,
      packLabel: line.packLabel,
      quantityPacks: line.quantityPacks,
      unitPrice: unitPrice.toNumber(),
      lineTotal: lineTotal.toNumber(),
      priceStatus: enquiry.quotedTotal ? "SUPPLIER_QUOTATION" : "PUBLISHED_CATALOGUE",
      availabilityStatus: line.availabilityStatus,
    });
  }

  if (enquiry.quotedTotal) {
    estimatedTotal = roundMoney(enquiry.quotedTotal.toString());
  }

  const orderNumber = `ORD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;
  const order = await prisma.order.create({
    data: {
      supplierId: params.supplierId,
      customerId: params.customerId,
      enquiryId: enquiry.id,
      orderNumber,
      status: OrderStatus.PENDING_SUPPLIER_CONFIRMATION,
      currency: enquiry.currency,
      estimatedTotal: estimatedTotal.toNumber(),
      deliveryDetails: {
        requirements: enquiry.deliveryRequirements,
      },
      notes: enquiry.notes,
      customerApprovedAt: new Date(),
      approvalMethod: "EXPLICIT_CHECKBOX",
      approvalIp: params.approvalIp ?? null,
      items: { create: orderItems },
    },
    include: { items: true },
  });

  await prisma.enquiry.update({
    where: { id: enquiry.id },
    data: {
      status: EnquiryStatus.ACCEPTED,
      customerApprovedQuoteAt: new Date(),
    },
  });

  if (params.reserveStock) {
    try {
      for (const item of order.items) {
        if (item.availabilityStatus === "STOCK_UNVERIFIED" || item.availabilityStatus === "INVENTORY_STALE") {
          continue;
        }
        await reserveVerifiedStock({
          supplierId: params.supplierId,
          customerId: params.customerId,
          variantId: item.variantId,
          quantityPacks: item.quantityPacks,
          enquiryId: enquiry.id,
          orderId: order.id,
          actorUserId: params.actorUserId,
        });
      }
    } catch (error) {
      await releaseReservationsForOrder({
        supplierId: params.supplierId,
        orderId: order.id,
        reason: "Reservation failed — order cancelled",
        actorUserId: params.actorUserId,
      });
      await prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.CANCELLED, notes: "Cancelled because verified stock could not be reserved." },
      });
      throw error;
    }
  }

  await prisma.analyticsEvent.create({
    data: {
      supplierId: params.supplierId,
      customerId: params.customerId,
      eventType: "ORDER_CREATED",
      entityType: "Order",
      entityId: order.id,
      payload: { orderNumber: order.orderNumber },
    },
  });

  return order;
}

export async function applySupplierOrderStatus(params: {
  supplierId: string;
  orderId: string;
  nextStatus: OrderStatus;
  confirmedTotal?: number;
  notes?: string;
  actorUserId?: string;
}) {
  const order = await prisma.order.findFirst({
    where: { id: params.orderId, supplierId: params.supplierId },
  });
  if (!order) throw new SecurityError("Order not found.", 404, "NOT_FOUND");
  assertOrderTransition(order.status, params.nextStatus);

  if (params.nextStatus === OrderStatus.CANCELLED || params.nextStatus === OrderStatus.REJECTED) {
    await releaseReservationsForOrder({
      supplierId: params.supplierId,
      orderId: order.id,
      reason: `Order ${params.nextStatus.toLowerCase()}`,
      actorUserId: params.actorUserId,
    });
  }

  const { convertReservationsToFulfilment } = await import("@/lib/services/reservations");
  if (params.nextStatus === OrderStatus.DISPATCHED) {
    await convertReservationsToFulfilment({
      supplierId: params.supplierId,
      orderId: order.id,
      actorUserId: params.actorUserId,
    });
  }

  return prisma.order.update({
    where: { id: order.id },
    data: {
      status: params.nextStatus,
      notes: params.notes ?? order.notes,
      ...(params.confirmedTotal !== undefined
        ? { confirmedTotal: roundMoney(params.confirmedTotal).toNumber() }
        : {}),
      ...(params.nextStatus === OrderStatus.CONFIRMED ? { supplierConfirmedAt: new Date() } : {}),
    },
    include: { items: true, customer: true },
  });
}
