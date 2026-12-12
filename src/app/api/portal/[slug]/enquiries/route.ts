import Decimal from "decimal.js";
import { NextRequest, NextResponse } from "next/server";
import { EnquiryStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  assertTenantAccess,
  requireSession,
  SecurityError,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { determineAvailabilityLabel } from "@/lib/services/chatbot";
import { enquiryCreateSchema } from "@/lib/validation/schemas";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const session = await requireSession();
    assertHasRole(session, [UserRole.BAKERY_CUSTOMER, UserRole.SUPPLIER_OWNER, UserRole.SUPPLIER_STAFF]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });

    assertTenantAccess(session, supplier.id, { allowCustomer: true });
    const customerProfile = session.customerProfiles.find((c) => c.supplierId === supplier.id);

    const enquiries = await prisma.enquiry.findMany({
      where: {
        supplierId: supplier.id,
        ...(session.role === UserRole.BAKERY_CUSTOMER && customerProfile
          ? { customerId: customerProfile.id }
          : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ enquiries });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const session = await requireSession();
    assertHasRole(session, [UserRole.BAKERY_CUSTOMER, UserRole.SUPPLIER_OWNER, UserRole.SUPPLIER_STAFF]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });

    assertTenantAccess(session, supplier.id, { allowCustomer: true });

    const customer = session.customerProfiles.find((c) => c.supplierId === supplier.id);
    if (!customer) {
      throw new SecurityError(
        "You must register as a bakery customer with this supplier to submit enquiries.",
        403,
        "CUSTOMER_REQUIRED"
      );
    }

    const body = await req.json();
    const parsed = enquiryCreateSchema.parse({ ...body, supplierSlug: slug });

    if (!parsed.customerConfirmed) {
      return NextResponse.json(
        { error: "Customer confirmation is required before submitting an enquiry." },
        { status: 400 }
      );
    }

    let estimatedTotal = new Decimal(0);
    const lineItems = [];

    for (const item of parsed.items) {
      const rawVariant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
        include: {
          product: true,
          packSizes: true,
          supplierPrices: { where: { isActive: true }, orderBy: { createdAt: "desc" }, take: 1 },
          inventory: true,
        },
      });
      const variant = assertRecordBelongsToTenant(rawVariant, supplier.id, "ProductVariant");

      const pack =
        (item.packSizeId ? variant.packSizes.find((p) => p.id === item.packSizeId) : null) ??
        variant.packSizes[0];
      const unitPrice = new Decimal(variant.supplierPrices[0]?.publishedPrice?.toString() ?? "0");
      const lineTotal = unitPrice.mul(item.quantityPacks);
      estimatedTotal = estimatedTotal.plus(lineTotal);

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
          : null
      );

      lineItems.push({
        variantId: variant.id,
        packSizeId: pack?.id ?? null,
        sku: variant.sku,
        productName: variant.product.name,
        packLabel: pack?.label ?? variant.name,
        quantityPacks: item.quantityPacks,
        publishedPrice: unitPrice.toDecimalPlaces(2).toNumber(),
        lineTotal: lineTotal.toDecimalPlaces(2).toNumber(),
        availabilityStatus,
      });
    }

    const enquiryNumber = `ENQ-${Date.now().toString().slice(-6)}`;
    const enquiry = await prisma.enquiry.create({
      data: {
        supplierId: supplier.id,
        customerId: customer.id,
        conversationId: parsed.conversationId ?? null,
        enquiryNumber,
        status: EnquiryStatus.SUBMITTED,
        items: lineItems,
        estimatedTotal: estimatedTotal.toDecimalPlaces(2).toNumber(),
        deliveryRequirements: parsed.deliveryRequirements ?? null,
        notes: parsed.notes ?? null,
        customerConfirmedAt: new Date(),
      },
    });

    await recordAuditLog({
      supplierId: supplier.id,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "ENQUIRY_SUBMITTED",
      resourceType: "Enquiry",
      resourceId: enquiry.id,
      details: { enquiryNumber, itemCount: lineItems.length },
    });

    return NextResponse.json({ enquiry }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
