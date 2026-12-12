import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  assertTenantAccess,
  requireSession,
  SecurityError,
} from "@/lib/security/tenant";
import { handleApiError } from "@/lib/security/http";
import { handleSupplierChatMessage } from "@/lib/services/chatbot";
import { chatMessageSchema } from "@/lib/validation/schemas";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const session = await requireSession();
    assertHasRole(session, [
      UserRole.BAKERY_CUSTOMER,
      UserRole.SUPPLIER_OWNER,
      UserRole.SUPPLIER_STAFF,
      UserRole.PLATFORM_ADMIN,
    ]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    }

    assertTenantAccess(session, supplier.id, { allowCustomer: true });

    const customerProfile = session.customerProfiles.find((c) => c.supplierId === supplier.id);

    const conversations = await prisma.conversation.findMany({
      where: {
        supplierId: supplier.id,
        ...(session.role === UserRole.BAKERY_CUSTOMER && customerProfile
          ? { customerId: customerProfile.id }
          : {}),
      },
      include: {
        messages: {
          where: { supplierId: supplier.id },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { lastMessageAt: "desc" },
      take: 20,
    });

    const requestedConvId = req.nextUrl.searchParams.get("conversationId");
    const activeConversation = requestedConvId
      ? conversations.find((c) => c.id === requestedConvId) ?? null
      : conversations[0] ?? null;

    return NextResponse.json({
      conversations,
      activeConversation,
    });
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
    assertHasRole(session, [
      UserRole.BAKERY_CUSTOMER,
      UserRole.SUPPLIER_OWNER,
      UserRole.SUPPLIER_STAFF,
      UserRole.PLATFORM_ADMIN,
    ]);

    const supplier = await prisma.supplier.findUnique({ where: { slug } });
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    }

    assertTenantAccess(session, supplier.id, { allowCustomer: true });

    const body = await req.json();
    const parsed = chatMessageSchema.parse({ ...body, supplierSlug: slug });

    let customerId = session.customerProfiles.find((c) => c.supplierId === supplier.id)?.id;

    // Allow supplier owner/staff testing their own isolated chatbot by binding to a test preview customer on their own tenant
    if (!customerId && session.role !== UserRole.BAKERY_CUSTOMER) {
      const previewCustomer = await prisma.bakeryCustomer.upsert({
        where: {
          supplierId_email: { supplierId: supplier.id, email: session.email },
        },
        update: {},
        create: {
          supplierId: supplier.id,
          bakeryName: `${supplier.businessName} (Staff Preview)`,
          contactName: session.name,
          email: session.email,
        },
      });
      customerId = previewCustomer.id;
    }

    if (!customerId) {
      throw new SecurityError(
        "No registered bakery customer profile found for this supplier.",
        403,
        "CUSTOMER_REQUIRED"
      );
    }

    const result = await handleSupplierChatMessage({
      supplierId: supplier.id,
      customerId,
      conversationId: parsed.conversationId,
      message: parsed.message,
      useSampleRecipe: parsed.useSampleRecipe,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
