import Decimal from "decimal.js";
import { MessageRole, StockFreshness, UnitOfMeasure } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  type AvailabilityLabel,
  sellableQuantity,
} from "@/lib/services/availability";
import { computeStockFreshness } from "@/lib/services/inventory";
import {
  buildBulkEnquiryLines,
  parseBulkRequestedItems,
  sumEstimatedEnquiryTotal,
  type BulkEnquiryLine,
} from "@/lib/services/bulk-enquiry";
import {
  calculatePacksForRequirement,
  computePricePerStandardUnit,
  parseUnitLabel,
  scaleRecipeQuantity,
} from "@/lib/services/units";
import {
  analyzePurchasingIntent,
  generateGroundedChatResponse,
} from "@/lib/services/gemini";
import {
  getApprovedSupplierProducts,
  retrieveSupplierKnowledge,
  TenantProductRecord,
} from "@/lib/services/retrieval";

export type { AvailabilityLabel };

export interface ChatbotProductCard {
  productId: string;
  supplierId: string;
  variantId: string;
  sku: string;
  productName: string;
  brandName: string | null;
  categoryName: string | null;
  description: string | null;
  packSizeId: string | null;
  packLabel: string;
  publishedPrice: string | null;
  currency: string;
  pricePerStandardUnit: string | null;
  standardUnit: string | null;
  availabilityStatus: AvailabilityLabel;
  availableQty: string | null;
  inventoryUnit: string | null;
  sourceUrl: string | null;
  matchKind: "EXACT" | "ALTERNATIVE" | "CATALOGUE";
}

export interface RecipeCalculationLine {
  ingredientName: string;
  originalQty: string;
  originalUnit: string;
  scaledRequiredQty: string;
  scaledRequiredUnit: string;
  matchedProduct?: ChatbotProductCard;
  packsRequired?: number;
  expectedExcessQty?: string;
  expectedExcessUnit?: string;
  conversionStatus: "OK" | "CONVERSION_MISSING" | "UNIT_MISMATCH" | "NO_PRODUCT_MATCH";
  note?: string;
}

export interface ChatbotStructuredPayload {
  intent: string;
  isLiveGemini: boolean;
  usedVectorSearch: boolean;
  exactMatches: ChatbotProductCard[];
  alternatives: ChatbotProductCard[];
  comparisonRows?: ChatbotProductCard[];
  recipeBreakdown?: {
    isSampleRecipe: boolean;
    sampleDisclosure?: string;
    originalYield: number;
    requestedYield: number;
    lines: RecipeCalculationLine[];
  };
  needsRecipeInput?: boolean;
  bulkEnquiry?: {
    lines: BulkEnquiryLine[];
    estimatedTotal: string;
    missingInformation: string[];
    neverAutoSubstituted: true;
  };
  suggestedQuestions: string[];
}

export const SAMPLE_CUPCAKE_RECIPE = {
  title: "Sample Standard Chocolate Cupcake Recipe (12 cupcakes)",
  originalYield: 12,
  assumptions:
    "Sample bakery formulation for 12 standard 55g chocolate cupcakes. Adjust to match your bakery's actual recipe before ordering.",
  ingredients: [
    { name: "flour", quantity: 180, unit: "G" as UnitOfMeasure },
    { name: "dark chocolate", quantity: 120, unit: "G" as UnitOfMeasure },
    { name: "butter", quantity: 115, unit: "G" as UnitOfMeasure },
    { name: "sugar", quantity: 180, unit: "G" as UnitOfMeasure },
    { name: "cocoa powder", quantity: 40, unit: "G" as UnitOfMeasure },
  ],
};

export function determineAvailabilityLabel(
  inventory: TenantProductRecord["variants"][0]["inventory"],
  staleAfterHours = 72
): AvailabilityLabel {
  if (!inventory) return "STOCK_UNVERIFIED";

  const computedFreshness = computeStockFreshness(
    inventory.freshness as StockFreshness,
    inventory.lastUpdatedAt,
    staleAfterHours
  );

  if (computedFreshness === StockFreshness.UNVERIFIED) return "STOCK_UNVERIFIED";
  if (computedFreshness === StockFreshness.STALE) return "INVENTORY_STALE";

  const net = sellableQuantity(inventory);

  if (net.lte(0)) return "OUT_OF_STOCK";
  if (net.lte(new Decimal(inventory.reorderThreshold))) return "PARTIALLY_AVAILABLE";
  return "VERIFIED_IN_STOCK";
}

function toProductCard(
  product: TenantProductRecord,
  matchKind: ChatbotProductCard["matchKind"],
  staleAfterHours = 72
): ChatbotProductCard | null {
  const variant = product.variants[0];
  if (!variant) return null;
  const pack = variant.packSizes.find((ps) => ps.isDefault) ?? variant.packSizes[0];

  const perStd =
    pack && variant.publishedPrice
      ? computePricePerStandardUnit(variant.publishedPrice, {
          packLabel: pack.label,
          packUnit: pack.packUnit as UnitOfMeasure,
          packQuantity: pack.packQuantity,
          baseUnit: pack.baseUnit as UnitOfMeasure | null,
          baseQuantityPerPack: pack.baseQuantityPerPack,
          isConversionVerified: pack.isConversionVerified,
          allowPartialPack: pack.allowPartialPack,
        })
      : null;

  return {
    productId: product.id,
    supplierId: product.supplierId,
    variantId: variant.id,
    sku: variant.sku,
    productName: product.name,
    brandName: product.brandName,
    categoryName: product.categoryName,
    description: product.description,
    packSizeId: pack?.id ?? null,
    packLabel: pack?.label ?? variant.name,
    publishedPrice: variant.publishedPrice,
    currency: variant.currency,
    pricePerStandardUnit: perStd?.pricePerUnit ?? null,
    standardUnit: perStd?.standardUnit ?? null,
    availabilityStatus: determineAvailabilityLabel(variant.inventory, staleAfterHours),
    availableQty: variant.inventory?.availableQty ?? null,
    inventoryUnit: variant.inventory?.unit ?? null,
    sourceUrl: product.sourceUrl,
    matchKind,
  };
}

/**
 * Matches an ingredient query + optional intended use strictly within one supplier's approved catalogue,
 * separating exact matches from alternatives (never silently substituting).
 */
export function matchSupplierProducts(params: {
  products: TenantProductRecord[];
  query: string;
  intendedUse?: string;
  staleAfterHours?: number;
}): {
  exactMatches: ChatbotProductCard[];
  alternatives: ChatbotProductCard[];
} {
  const tokens = params.query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !["for", "with", "and", "the", "need", "want"].includes(t));

  const useTokens = (params.intendedUse ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  const exactMatches: ChatbotProductCard[] = [];
  const alternatives: ChatbotProductCard[] = [];

  for (const product of params.products) {
    const haystack = [
      product.name,
      product.brandName ?? "",
      product.categoryName ?? "",
      product.description ?? "",
      product.intendedUses.join(" "),
    ]
      .join(" ")
      .toLowerCase();

    const matchedTokens = tokens.filter((t) => haystack.includes(t));
    if (matchedTokens.length === 0) continue;

    const allTokensMatch = tokens.length > 0 && matchedTokens.length === tokens.length;
    const useMatched =
      useTokens.length === 0 ||
      useTokens.some((ut) => haystack.includes(ut)) ||
      product.intendedUses.some((iu) =>
        useTokens.some((ut) => iu.toLowerCase().includes(ut))
      );

    if (allTokensMatch && useMatched) {
      const card = toProductCard(product, "EXACT", params.staleAfterHours);
      if (card) exactMatches.push(card);
    } else {
      const card = toProductCard(product, "ALTERNATIVE", params.staleAfterHours);
      if (card) alternatives.push(card);
    }
  }

  return { exactMatches, alternatives };
}

/**
 * Processes a customer chat message strictly within a single supplier tenant.
 */
export async function handleSupplierChatMessage(params: {
  supplierId: string;
  customerId: string;
  conversationId?: string;
  message: string;
  useSampleRecipe?: boolean;
}) {
  const supplier = await prisma.supplier.findUnique({
    where: { id: params.supplierId },
  });
  if (!supplier) {
    throw new Error("Supplier workspace not found.");
  }

  const customer = await prisma.bakeryCustomer.findFirst({
    where: { id: params.customerId, supplierId: params.supplierId },
  });
  if (!customer) {
    throw new Error("Customer does not belong to this supplier workspace.");
  }

  const purchasingRules = (supplier.purchasingRules ?? {}) as {
    staleAfterHours?: number;
  };
  const staleAfterHours = purchasingRules.staleAfterHours ?? 72;

  // Locate or create conversation scoped to this supplierId & customerId
  let conversation = params.conversationId
    ? await prisma.conversation.findFirst({
        where: {
          id: params.conversationId,
          supplierId: params.supplierId,
          customerId: params.customerId,
        },
      })
    : null;

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        supplierId: params.supplierId,
        customerId: params.customerId,
        title: params.message.slice(0, 60),
      },
    });
  }

  await prisma.message.create({
    data: {
      supplierId: params.supplierId,
      conversationId: conversation.id,
      role: MessageRole.CUSTOMER,
      content: params.message,
    },
  });

  // Load ONLY this supplier's approved catalogue and knowledge chunks
  const [products, retrieval, intentAnalysis] = await Promise.all([
    getApprovedSupplierProducts(params.supplierId),
    retrieveSupplierKnowledge({
      supplierId: params.supplierId,
      query: params.message,
    }),
    analyzePurchasingIntent({
      message: params.message,
      supplierName: supplier.businessName,
      supplierInstructions: supplier.chatbotInstructions,
    }),
  ]);

  const parsedIntent = intentAnalysis.parsed;
  const exactMatches: ChatbotProductCard[] = [];
  const alternatives: ChatbotProductCard[] = [];
  let comparisonRows: ChatbotProductCard[] | undefined;
  let recipeBreakdown: ChatbotStructuredPayload["recipeBreakdown"];
  let needsRecipeInput = false;
  let bulkEnquiry: ChatbotStructuredPayload["bulkEnquiry"];
  let fallbackText = "";

  if (parsedIntent.intent === "RECIPE_TO_ORDER") {
    const requestedYield = parsedIntent.requestedYield ?? 100;

    if (params.useSampleRecipe) {
      const sample = SAMPLE_CUPCAKE_RECIPE;
      const lines: RecipeCalculationLine[] = sample.ingredients.map((ing) => {
        const scaled = scaleRecipeQuantity({
          originalQty: ing.quantity,
          originalYield: sample.originalYield,
          requestedYield,
        });
        const matched = matchSupplierProducts({
          products,
          query: ing.name,
          staleAfterHours,
        });
        const card = matched.exactMatches[0] ?? matched.alternatives[0];
        const prodRecord = card ? products.find((p) => p.id === card.productId) : undefined;
        const pack = prodRecord?.variants[0]?.packSizes[0];

        if (!card || !pack) {
          return {
            ingredientName: ing.name,
            originalQty: String(ing.quantity),
            originalUnit: ing.unit,
            scaledRequiredQty: scaled.toDecimalPlaces(2).toString(),
            scaledRequiredUnit: ing.unit,
            conversionStatus: "NO_PRODUCT_MATCH",
            note: `No matching ${ing.name} found in ${supplier.businessName}'s approved catalogue.`,
          };
        }

        const calc = calculatePacksForRequirement(scaled, ing.unit, {
          packLabel: pack.label,
          packUnit: pack.packUnit as UnitOfMeasure,
          packQuantity: pack.packQuantity,
          baseUnit: pack.baseUnit as UnitOfMeasure | null,
          baseQuantityPerPack: pack.baseQuantityPerPack,
          isConversionVerified: pack.isConversionVerified,
          allowPartialPack: pack.allowPartialPack,
        });

        return {
          ingredientName: ing.name,
          originalQty: String(ing.quantity),
          originalUnit: ing.unit,
          scaledRequiredQty: calc.recipeRequirementQty,
          scaledRequiredUnit: calc.recipeRequirementUnit,
          matchedProduct: card,
          packsRequired: calc.packsRequired,
          expectedExcessQty: calc.expectedExcessQty,
          expectedExcessUnit: calc.expectedExcessUnit,
          conversionStatus: calc.status,
          note: calc.clarificationMessage,
        };
      });

      recipeBreakdown = {
        isSampleRecipe: true,
        sampleDisclosure: `${sample.title} — ${sample.assumptions}`,
        originalYield: sample.originalYield,
        requestedYield,
        lines,
      };
      fallbackText = `Using our **disclosed sample recipe** (${sample.title}, scaled from ${sample.originalYield} to ${requestedYield}), here are the calculated ingredient requirements and ${supplier.businessName} pack quantities.`;
    } else if (
      parsedIntent.recipeIngredients &&
      parsedIntent.recipeIngredients.length > 0 &&
      parsedIntent.originalYield
    ) {
      const origYield = parsedIntent.originalYield;
      const lines: RecipeCalculationLine[] = parsedIntent.recipeIngredients.map((ing) => {
        const parsedUnit = parseUnitLabel(ing.unit) ?? "G";
        const scaled = scaleRecipeQuantity({
          originalQty: ing.quantity,
          originalYield: origYield,
          requestedYield,
        });
        const matched = matchSupplierProducts({
          products,
          query: ing.name,
          staleAfterHours,
        });
        const card = matched.exactMatches[0] ?? matched.alternatives[0];
        const prodRecord = card ? products.find((p) => p.id === card.productId) : undefined;
        const pack = prodRecord?.variants[0]?.packSizes[0];

        if (!card || !pack) {
          return {
            ingredientName: ing.name,
            originalQty: String(ing.quantity),
            originalUnit: parsedUnit,
            scaledRequiredQty: scaled.toDecimalPlaces(2).toString(),
            scaledRequiredUnit: parsedUnit,
            conversionStatus: "NO_PRODUCT_MATCH",
            note: `No matching ${ing.name} found in ${supplier.businessName}'s approved catalogue.`,
          };
        }

        const calc = calculatePacksForRequirement(scaled, parsedUnit, {
          packLabel: pack.label,
          packUnit: pack.packUnit as UnitOfMeasure,
          packQuantity: pack.packQuantity,
          baseUnit: pack.baseUnit as UnitOfMeasure | null,
          baseQuantityPerPack: pack.baseQuantityPerPack,
          isConversionVerified: pack.isConversionVerified,
          allowPartialPack: pack.allowPartialPack,
        });

        return {
          ingredientName: ing.name,
          originalQty: String(ing.quantity),
          originalUnit: parsedUnit,
          scaledRequiredQty: calc.recipeRequirementQty,
          scaledRequiredUnit: calc.recipeRequirementUnit,
          matchedProduct: card,
          packsRequired: calc.packsRequired,
          expectedExcessQty: calc.expectedExcessQty,
          expectedExcessUnit: calc.expectedExcessUnit,
          conversionStatus: calc.status,
          note: calc.clarificationMessage,
        };
      });

      recipeBreakdown = {
        isSampleRecipe: false,
        originalYield: origYield,
        requestedYield,
        lines,
      };
      fallbackText = `Scaled your recipe from ${origYield} to ${requestedYield} units using Required = Original × (${requestedYield} / ${origYield}). Review the ingredient requirements, pack counts, and excess quantities below.`;
    } else {
      needsRecipeInput = true;
      fallbackText = `I will not invent recipe quantities. To calculate ingredients for ${requestedYield} items, please **paste your bakery recipe** (including original yield and ingredient quantities/units), OR click **"Use Sample Recipe"** to calculate with a clearly disclosed sample formulation.`;
    }
  } else if (parsedIntent.intent === "PRODUCT_COMPARISON") {
    const query = parsedIntent.comparisonCategoryOrKeyword ?? parsedIntent.ingredientQuery ?? "";
    const matched = matchSupplierProducts({ products, query, staleAfterHours });
    comparisonRows = [...matched.exactMatches, ...matched.alternatives];
    if (comparisonRows.length === 0) {
      comparisonRows = products
        .map((p) => toProductCard(p, "CATALOGUE", staleAfterHours))
        .filter((c): c is ChatbotProductCard => c !== null)
        .slice(0, 5);
    }
    fallbackText =
      comparisonRows.length > 0
        ? `Here is a side-by-side comparison within ${supplier.businessName}'s approved catalogue, showing brand, pack size, published price, price per standard unit (where conversion is verified), and stock status.`
        : `No matching products were found in ${supplier.businessName}'s approved catalogue to compare.`;
  } else if (parsedIntent.intent === "CATALOGUE_QA") {
    const query = parsedIntent.ingredientQuery ?? "";
    if (query) {
      const matched = matchSupplierProducts({ products, query, staleAfterHours });
      exactMatches.push(...matched.exactMatches);
      alternatives.push(...matched.alternatives);
    } else {
      for (const p of products.slice(0, 8)) {
        const card = toProductCard(p, "CATALOGUE", staleAfterHours);
        if (card) exactMatches.push(card);
      }
    }
    fallbackText =
      exactMatches.length + alternatives.length > 0
        ? `From ${supplier.businessName}'s approved catalogue, here are the matching items with verified stock status and source attribution.`
        : `I could not find any products matching "${query}" in ${supplier.businessName}'s approved catalogue.`;
  } else if (parsedIntent.intent === "BULK_ENQUIRY") {
    const requestedItems =
      parsedIntent.requestedItems && parsedIntent.requestedItems.length > 0
        ? parsedIntent.requestedItems
        : parseBulkRequestedItems(params.message);
    const lines = buildBulkEnquiryLines({
      products,
      requestedItems,
      staleAfterHours,
      match: (query) => matchSupplierProducts({ products, query, staleAfterHours }),
      availabilityLabel: determineAvailabilityLabel,
    });
    const missingInformation = lines.flatMap((line) =>
      line.missingFields.map((field) => `${line.requestedProduct}: ${field}`)
    );
    bulkEnquiry = {
      lines,
      estimatedTotal: sumEstimatedEnquiryTotal(lines),
      missingInformation,
      neverAutoSubstituted: true,
    };
    for (const line of lines) {
      if (line.matched) exactMatches.push(line.matched);
      alternatives.push(...line.alternatives);
    }
    fallbackText = missingInformation.length
      ? `I extracted a multi-item enquiry for ${supplier.businessName} but still need: ${missingInformation.join("; ")}. Same-supplier alternatives are listed separately and will never be substituted automatically.`
      : `I built a structured enquiry draft for ${supplier.businessName} with ${lines.length} line(s). Estimated catalogue total ${sumEstimatedEnquiryTotal(lines)} is not a final confirmed price. Please review availability, pack counts, and confirm before submitting.`;
  } else {
    const query = parsedIntent.ingredientQuery ?? params.message;
    const matched = matchSupplierProducts({
      products,
      query,
      intendedUse: parsedIntent.intendedUse,
      staleAfterHours,
    });
    exactMatches.push(...matched.exactMatches);
    alternatives.push(...matched.alternatives);

    if (exactMatches.length > 0 && alternatives.length > 0) {
      fallbackText = `Found ${exactMatches.length} exact match(es) and ${alternatives.length} separate alternative(s) in ${supplier.businessName}'s catalogue. Alternatives are shown separately and never silently substituted.`;
    } else if (exactMatches.length > 0) {
      fallbackText = `Found ${exactMatches.length} exact match(es) in ${supplier.businessName}'s approved catalogue.`;
    } else if (alternatives.length > 0) {
      fallbackText = `No exact match found for "${query}", so here are ${alternatives.length} clearly labelled alternative(s) from ${supplier.businessName}'s catalogue.`;
    } else {
      fallbackText = `I found no matching products for "${query}" in ${supplier.businessName}'s approved catalogue. Would you like to refine the ingredient name or ask about another category?`;
    }
  }

  const groundedFacts = JSON.stringify({
    supplier: supplier.businessName,
    exactMatches,
    alternatives,
    comparisonRows,
    recipeBreakdown,
    bulkEnquiry,
    knowledgeSnippets: retrieval.chunks.map((c) => ({ title: c.title, content: c.content })),
    faqs: supplier.chatbotFaqs,
  });

  const finalResponse = await generateGroundedChatResponse({
    supplierName: supplier.businessName,
    supplierInstructions: supplier.chatbotInstructions,
    customerMessage: params.message,
    groundedFacts,
    fallbackText,
  });

  const structuredPayload: ChatbotStructuredPayload = {
    intent: parsedIntent.intent,
    isLiveGemini: !finalResponse.isMock,
    usedVectorSearch: retrieval.usedVectorSearch,
    exactMatches,
    alternatives,
    comparisonRows,
    recipeBreakdown,
    needsRecipeInput,
    bulkEnquiry,
    suggestedQuestions: [
      "I need chocolate for cake coating.",
      "Which whipping cream products do you sell?",
      "I need 10 kg chocolate, 5 boxes of cream and 2 cartons of butter.",
      "I need ingredients for 100 chocolate cupcakes.",
    ],
  };

  const assistantMsg = await prisma.message.create({
    data: {
      supplierId: params.supplierId,
      conversationId: conversation.id,
      role: MessageRole.ASSISTANT,
      content: finalResponse.text,
      structuredPayload: structuredPayload as unknown as Record<string, never>,
    },
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { lastMessageAt: new Date() },
  });

  await prisma.analyticsEvent.create({
    data: {
      supplierId: params.supplierId,
      customerId: params.customerId,
      eventType: "CHAT_INTERACTION",
      entityType: "CONVERSATION",
      entityId: conversation.id,
      payload: {
        intent: parsedIntent.intent,
        query: params.message.slice(0, 200),
      },
    },
  });

  return {
    conversationId: conversation.id,
    message: assistantMsg,
    structuredPayload,
  };
}
