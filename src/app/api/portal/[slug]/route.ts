import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/security/http";
import { getApprovedSupplierProducts } from "@/lib/services/retrieval";
import { determineAvailabilityLabel } from "@/lib/services/chatbot";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;

    const supplier = await prisma.supplier.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        businessName: true,
        description: true,
        logoUrl: true,
        city: true,
        country: true,
        contactEmail: true,
        contactPhone: true,
        chatbotName: true,
        chatbotGreeting: true,
        chatbotFaqs: true,
        purchasingRules: true,
        deliveryRules: true,
        brandAccentColor: true,
        status: true,
      },
    });

    if (!supplier || supplier.status !== "ACTIVE") {
      return NextResponse.json({ error: "Supplier workspace not found." }, { status: 404 });
    }

    const rules = (supplier.purchasingRules ?? {}) as { staleAfterHours?: number };
    const staleAfterHours = rules.staleAfterHours ?? 72;

    const products = await getApprovedSupplierProducts(supplier.id);
    const enrichedProducts = products.map((p) => {
      const v = p.variants[0];
      return {
        ...p,
        availabilityStatus: v
          ? determineAvailabilityLabel(v.inventory, staleAfterHours)
          : "STOCK_UNVERIFIED",
      };
    });

    return NextResponse.json({
      supplier,
      products: enrichedProducts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
