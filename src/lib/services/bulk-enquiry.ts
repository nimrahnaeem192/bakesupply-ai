import Decimal from "decimal.js";
import { UnitOfMeasure } from "@prisma/client";
import {
  evaluateRequestedAvailability,
  type AvailabilityLabel,
} from "@/lib/services/availability";
import type { ChatbotProductCard } from "@/lib/services/chatbot";
import { moneyMul, priceDisclaimer, roundMoney } from "@/lib/services/money";
import { calculatePacksForRequirement, parseUnitLabel } from "@/lib/services/units";
import type { TenantProductRecord } from "@/lib/services/retrieval";

export interface RequestedLine {
  product: string;
  quantity: number;
  unit: string;
}

export interface BulkEnquiryLine {
  requestedProduct: string;
  requestedQty: string;
  requestedUnit: string;
  matched: ChatbotProductCard | null;
  alternatives: ChatbotProductCard[];
  packLabel: string | null;
  packsRequired: number | null;
  expectedExcessQty: string | null;
  publishedPrice: string | null;
  estimatedLineTotal: string | null;
  currency: string;
  availabilityStatus: AvailabilityLabel;
  shortageQty: string | null;
  conversionStatus: "OK" | "CONVERSION_MISSING" | "UNIT_MISMATCH" | "NO_PRODUCT_MATCH" | "MISSING_INFO";
  priceDisclaimer: string;
  note?: string;
  missingFields: string[];
}

export function parseBulkRequestedItems(message: string): RequestedLine[] {
  const items: RequestedLine[] = [];
  const regex =
    /(\d+(?:\.\d+)?)\s*(kg|g|l|litre|litres|ml|pcs|pieces|piece|box|boxes|carton|cartons|pack|packs)\s+(?:of\s+)?([a-z][a-z0-9\s-]{1,40}?)(?=,|\n|;|\band\b|$)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(message)) !== null) {
    const quantity = Number(match[1]);
    const unit = match[2] ?? "";
    const product = (match[3] ?? "").trim();
    if (quantity > 0 && unit && product) {
      items.push({ product, quantity, unit });
    }
  }
  return items;
}

export function buildBulkEnquiryLines(params: {
  products: TenantProductRecord[];
  requestedItems: RequestedLine[];
  staleAfterHours?: number;
  match: (query: string) => { exactMatches: ChatbotProductCard[]; alternatives: ChatbotProductCard[] };
  availabilityLabel: (
    inventory: TenantProductRecord["variants"][0]["inventory"],
    staleAfterHours?: number
  ) => AvailabilityLabel;
}): BulkEnquiryLine[] {
  return params.requestedItems.map((item) => {
    const missingFields: string[] = [];
    const parsedUnit = parseUnitLabel(item.unit);
    if (!parsedUnit) missingFields.push("unit");
    if (!item.product) missingFields.push("product");
    if (!item.quantity) missingFields.push("quantity");

    const matched = params.match(item.product);
    const card = matched.exactMatches[0] ?? null;
    const alternatives = matched.alternatives;
    const prod = card ? params.products.find((p) => p.id === card.productId) : undefined;
    const variant = prod?.variants[0];
    const pack = variant?.packSizes.find((p) => p.isDefault) ?? variant?.packSizes[0];

    if (!card || !variant || !pack || !parsedUnit) {
      return {
        requestedProduct: item.product,
        requestedQty: String(item.quantity),
        requestedUnit: item.unit,
        matched: card,
        alternatives,
        packLabel: pack?.label ?? null,
        packsRequired: null,
        expectedExcessQty: null,
        publishedPrice: card?.publishedPrice ?? null,
        estimatedLineTotal: null,
        currency: card?.currency ?? "USD",
        availabilityStatus: (card?.availabilityStatus ?? "STOCK_UNVERIFIED") as AvailabilityLabel,
        shortageQty: null,
        conversionStatus: card ? "MISSING_INFO" : "NO_PRODUCT_MATCH",
        priceDisclaimer: priceDisclaimer("PUBLISHED_CATALOGUE"),
        note: card
          ? "Need a verified pack conversion or unit before this line can be quoted."
          : `No match in this supplier's approved catalogue for "${item.product}". Alternatives, if any, are listed separately and are not substituted automatically.`,
        missingFields: missingFields.length ? missingFields : ["catalogue match"],
      };
    }

    const calc = calculatePacksForRequirement(item.quantity, parsedUnit, {
      packLabel: pack.label,
      packUnit: pack.packUnit as UnitOfMeasure,
      packQuantity: pack.packQuantity,
      baseUnit: pack.baseUnit as UnitOfMeasure | null,
      baseQuantityPerPack: pack.baseQuantityPerPack,
      isConversionVerified: pack.isConversionVerified,
      allowPartialPack: pack.allowPartialPack,
    });

    const packsRequired = calc.packsRequired ?? null;
    const publishedPrice = card.publishedPrice;
    const estimatedLineTotal =
      packsRequired && publishedPrice
        ? moneyMul(publishedPrice, packsRequired).toFixed(2)
        : null;

    const requestEval = evaluateRequestedAvailability({
      inventory: variant.inventory,
      requestedPacks: packsRequired ?? 0,
      staleAfterHours: params.staleAfterHours,
    });

    const generalLabel = params.availabilityLabel(variant.inventory, params.staleAfterHours);
    const availabilityStatus =
      requestEval.label === "PARTIALLY_AVAILABLE" ? requestEval.label : generalLabel;

    return {
      requestedProduct: item.product,
      requestedQty: String(item.quantity),
      requestedUnit: parsedUnit,
      matched: card,
      alternatives,
      packLabel: pack.label,
      packsRequired,
      expectedExcessQty: calc.expectedExcessQty ?? null,
      publishedPrice,
      estimatedLineTotal,
      currency: card.currency,
      availabilityStatus,
      shortageQty: new Decimal(requestEval.shortageQty).gt(0) ? requestEval.shortageQty : null,
      conversionStatus: calc.status === "OK" ? "OK" : calc.status,
      priceDisclaimer: priceDisclaimer("ESTIMATED_TOTAL"),
      note: calc.clarificationMessage,
      missingFields,
    };
  });
}

export function sumEstimatedEnquiryTotal(lines: BulkEnquiryLine[]): string {
  const total = lines.reduce((acc, line) => {
    if (!line.estimatedLineTotal) return acc;
    return acc.plus(roundMoney(line.estimatedLineTotal));
  }, new Decimal(0));
  return total.toFixed(2);
}
