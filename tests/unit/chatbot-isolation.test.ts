import { describe, expect, it, vi, beforeEach } from "vitest";
import { StockFreshness } from "@prisma/client";
import { handleSupplierChatMessage } from "@/lib/services/chatbot";

const {
  productFindManyMock,
  knowledgeFindManyMock,
  conversationCreateMock,
  messageCreateMock,
} = vi.hoisted(() => ({
  productFindManyMock: vi.fn(),
  knowledgeFindManyMock: vi.fn(),
  conversationCreateMock: vi.fn(),
  messageCreateMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    supplier: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id === "supplier_a") {
          return {
            id: "supplier_a",
            slug: "artisan-cocoa",
            businessName: "Artisan Flour & Cocoa Co.",
            chatbotInstructions: "Quote full kg bags.",
            chatbotFaqs: [],
            purchasingRules: { staleAfterHours: 72 },
          };
        }
        return null;
      }),
    },
    bakeryCustomer: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; supplierId: string } }) => {
        if (where.id === "cust_a" && where.supplierId === "supplier_a") {
          return { id: "cust_a", supplierId: "supplier_a", bakeryName: "Sweet Crumb" };
        }
        return null;
      }),
    },
    conversation: {
      findFirst: vi.fn(async () => null),
      create: conversationCreateMock.mockImplementation(async ({ data }) => ({
        id: "conv_a1",
        ...data,
      })),
      update: vi.fn(async () => ({})),
    },
    message: {
      create: messageCreateMock.mockImplementation(async ({ data }) => ({
        id: `msg_${Math.random()}`,
        createdAt: new Date(),
        ...data,
      })),
    },
    product: {
      findMany: productFindManyMock.mockImplementation(
        async ({ where }: { where: { supplierId: string } }) => {
          if (where.supplierId === "supplier_a") {
            return [
              {
                id: "prod_a_choc",
                supplierId: "supplier_a",
                name: "Dark Couverture Chocolate 70%",
                slug: "dark-couverture-70",
                description: "For cake coating and ganache.",
                intendedUses: ["cake coating", "cupcakes"],
                specifications: {},
                imageUrl: null,
                sourceUrl: "https://artisancocoa.example.com/choc",
                pageTitle: "Dark Couverture",
                category: { name: "Chocolate" },
                brand: { name: "Callebaut" },
                variants: [
                  {
                    id: "var_a_1",
                    sku: "AC-CHOC-1KG",
                    name: "1 kg Pack",
                    packSizes: [
                      {
                        id: "ps_a_1",
                        label: "1 kg Pack",
                        packUnit: "KG",
                        packQuantity: "1",
                        baseUnit: "KG",
                        baseQuantityPerPack: "1",
                        isConversionVerified: true,
                        allowPartialPack: false,
                        isDefault: true,
                      },
                    ],
                    supplierPrices: [{ publishedPrice: "20.00", currency: "USD" }],
                    inventory: {
                      availableQty: "50",
                      reservedQty: "0",
                      incomingQty: "0",
                      reorderThreshold: "5",
                      unit: "KG",
                      source: "MANUAL",
                      freshness: StockFreshness.VERIFIED,
                      lastUpdatedAt: new Date(),
                    },
                  },
                ],
              },
              {
                id: "prod_a_cream",
                supplierId: "supplier_a",
                name: "UHT Whipping Cream 35%",
                slug: "uht-whipping-cream-35",
                description: "French whipping cream.",
                intendedUses: ["whipping"],
                specifications: {},
                imageUrl: null,
                sourceUrl: "https://artisancocoa.example.com/cream",
                pageTitle: "Whipping Cream",
                category: { name: "Dairy" },
                brand: { name: "Elle & Vire" },
                variants: [
                  {
                    id: "var_a_2",
                    sku: "AC-CREAM-1L",
                    name: "1 L Pack",
                    packSizes: [
                      {
                        id: "ps_a_2",
                        label: "1 L Pack",
                        packUnit: "LITRE",
                        packQuantity: "1",
                        baseUnit: "LITRE",
                        baseQuantityPerPack: "1",
                        isConversionVerified: true,
                        allowPartialPack: false,
                        isDefault: true,
                      },
                    ],
                    supplierPrices: [{ publishedPrice: "6.40", currency: "USD" }],
                    inventory: {
                      availableQty: "100",
                      reservedQty: "0",
                      incomingQty: "0",
                      reorderThreshold: "10",
                      unit: "LITRE",
                      source: "MANUAL",
                      freshness: StockFreshness.VERIFIED,
                      lastUpdatedAt: new Date(),
                    },
                  },
                ],
              },
            ];
          }
          return [];
        }
      ),
    },
    knowledgeChunk: {
      findMany: knowledgeFindManyMock.mockResolvedValue([]),
    },
    analyticsEvent: {
      create: vi.fn(async () => ({})),
    },
  },
}));

describe("Chatbot Tenant Isolation & Procurement Flows", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    productFindManyMock.mockClear();
    knowledgeFindManyMock.mockClear();
  });

  it("enforces tenantId filter on all product and knowledge retrieval queries", async () => {
    const res = await handleSupplierChatMessage({
      supplierId: "supplier_a",
      customerId: "cust_a",
      message: "I need chocolate for cake coating.",
    });

    expect(productFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ supplierId: "supplier_a" }),
      })
    );
    expect(knowledgeFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ supplierId: "supplier_a" }),
      })
    );
    expect(res.structuredPayload.exactMatches[0]?.supplierId).toBe("supplier_a");
    expect(res.structuredPayload.exactMatches[0]?.productName).toBe("Dark Couverture Chocolate 70%");
  });

  it("blocks a customer from chatting inside another supplier's workspace", async () => {
    await expect(
      handleSupplierChatMessage({
        supplierId: "supplier_a",
        customerId: "cust_from_supplier_b",
        message: "Hello",
      })
    ).rejects.toThrow(/Customer does not belong to this supplier workspace/);
  });

  it("asks for recipe instead of inventing quantities, and discloses sample recipe when selected", async () => {
    const missing = await handleSupplierChatMessage({
      supplierId: "supplier_a",
      customerId: "cust_a",
      message: "I need ingredients for 100 chocolate cupcakes.",
    });
    expect(missing.structuredPayload.needsRecipeInput).toBe(true);
    expect(missing.message.content).toMatch(/will not invent recipe quantities/i);

    const sampleRes = await handleSupplierChatMessage({
      supplierId: "supplier_a",
      customerId: "cust_a",
      message: "I need ingredients for 100 chocolate cupcakes.",
      useSampleRecipe: true,
    });
    expect(sampleRes.structuredPayload.recipeBreakdown?.isSampleRecipe).toBe(true);
    expect(sampleRes.structuredPayload.recipeBreakdown?.sampleDisclosure).toContain("Sample");
    // 120g dark chocolate * (100/12) = 1000g = 1 kg -> 1 pack of 1 kg Dark Couverture
    const chocLine = sampleRes.structuredPayload.recipeBreakdown?.lines.find(
      (l) => l.ingredientName === "dark chocolate"
    );
    expect(chocLine?.scaledRequiredQty).toBe("1000");
    expect(chocLine?.packsRequired).toBe(1);
  });

  it("supports same-supplier product comparison with price per standard unit", async () => {
    const comp = await handleSupplierChatMessage({
      supplierId: "supplier_a",
      customerId: "cust_a",
      message: "Compare whipping cream products",
    });
    expect(comp.structuredPayload.comparisonRows).toHaveLength(1);
    expect(comp.structuredPayload.comparisonRows?.[0]?.pricePerStandardUnit).toBe("6.4");
    expect(comp.structuredPayload.comparisonRows?.[0]?.standardUnit).toBe("LITRE");
  });
});
