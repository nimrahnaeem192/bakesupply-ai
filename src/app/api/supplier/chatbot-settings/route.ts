import { NextRequest, NextResponse } from "next/server";
import { KnowledgeSourceType, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertHasRole,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import { chatbotSettingsSchema } from "@/lib/validation/schemas";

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

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: {
        id: true,
        businessName: true,
        chatbotName: true,
        chatbotGreeting: true,
        chatbotInstructions: true,
        chatbotFaqs: true,
        purchasingRules: true,
        deliveryRules: true,
      },
    });

    return NextResponse.json({ settings: supplier });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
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
    const parsed = chatbotSettingsSchema.parse(body);

    const updated = await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        chatbotName: parsed.chatbotName,
        chatbotGreeting: parsed.chatbotGreeting,
        chatbotInstructions: parsed.chatbotInstructions || null,
        chatbotFaqs: parsed.chatbotFaqs,
        purchasingRules: parsed.purchasingRules,
        deliveryRules: parsed.deliveryRules,
      },
    });

    // Sync FAQ knowledge chunks strictly for this supplierId
    await prisma.knowledgeChunk.deleteMany({
      where: { supplierId, sourceType: KnowledgeSourceType.FAQ },
    });
    if (parsed.chatbotFaqs.length > 0) {
      await prisma.knowledgeChunk.createMany({
        data: parsed.chatbotFaqs.map((faq) => ({
          supplierId,
          sourceType: KnowledgeSourceType.FAQ,
          title: faq.question,
          content: `FAQ: ${faq.question}\nAnswer: ${faq.answer}`,
        })),
      });
    }

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "CHATBOT_SETTINGS_UPDATED",
      resourceType: "Supplier",
      resourceId: supplierId,
    });

    return NextResponse.json({ settings: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
