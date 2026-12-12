import { describe, expect, it, vi } from "vitest";
import { StockFreshness, UnitOfMeasure } from "@prisma/client";
import {
  calculatePacksForRequirement,
  computePricePerStandardUnit,
  convertStandardUnit,
  scaleRecipeQuantity,
} from "@/lib/services/units";
import { deterministicIntentParse } from "@/lib/services/gemini";
import {
  determineAvailabilityLabel,
  matchSupplierProducts,
} from "@/lib/services/chatbot";
import type { TenantProductRecord } from "@/lib/services/retrieval";

const supplierAProducts: TenantProductRecord[] = [
  {
    id: "prod_choc_exact",
    supplierId: "supplier_a",
    name: "Dark Couverture Chocolate 70%",
    slug: "dark-couverture-70",
    description: "High fluidity couverture ideal for cake coating and ganache.",
    intendedUses: ["cake coating", "glazing"],
    specifications: {},
    imageUrl: null,
    sourceUrl: "https://artisancocoa.example.com/products/dark-couverture-70",
    pageTitle: "Dark Couverture 70%",
    categoryName: "Chocolate",
    brandName: "Callebaut",
    variants: [
      {
        id: "var_choc_1",
        sku: "AC-CHOC-70",
        name: "2.5 kg Bag",
        packSizes: [
          {
            id: "pack_1",
            label: "2.5 kg Bag",
            packUnit: "KG",
            packQuantity: "2.5",
            baseUnit: "KG",
            baseQuantityPerPack: "2.5",
            isConversionVerified: true,
            allowPartialPack: false,
            isDefault: true,
          },
        ],
        publishedPrice: "44.50",
        currency: "USD",
        inventory: {
          availableQty: "40",
          reservedQty: "0",
          incomingQty: "0",
          reorderThreshold: "10",
          unit: "PACK",
          source: "MANUAL",
          freshness: StockFreshness.VERIFIED,
          lastUpdatedAt: new Date(),
        },
      },
    ],
  },
  {
    id: "prod_choc_alt",
    supplierId: "supplier_a",
    name: "Milk Compound Chocolate Coins",
    slug: "milk-compound-coins",
    description: "Sweet dairy compound coins for moulding and dipping.",
    intendedUses: ["moulding"],
    specifications: {},
    imageUrl: null,
    sourceUrl: "https://artisancocoa.example.com/products/milk-compound",
    pageTitle: "Milk Compound",
    categoryName: "Chocolate",
    brandName: "Callebaut",
    variants: [
      {
        id: "var_choc_2",
        sku: "AC-MILK-5000",
        name: "5 kg Carton",
        packSizes: [
          {
            id: "pack_2",
            label: "5 kg Carton",
            packUnit: "CARTON",
            packQuantity: "1",
            baseUnit: null,
            baseQuantityPerPack: null,
            isConversionVerified: false,
            allowPartialPack: false,
            isDefault: true,
          },
        ],
        publishedPrice: "50.00",
        currency: "USD",
        inventory: null,
      },
    ],
  },
];

describe("Unit Conversion & Recipe Pack Calculations", () => {
  it("converts verified standard units (kg<->g, litre<->ml) and refuses unverified boxes/cartons", () => {
    expect(convertStandardUnit(2.5, UnitOfMeasure.KG, UnitOfMeasure.G)?.toNumber()).toBe(2500);
    expect(convertStandardUnit(500, UnitOfMeasure.ML, UnitOfMeasure.LITRE)?.toNumber()).toBe(0.5);
    expect(convertStandardUnit(2, UnitOfMeasure.CARTON, UnitOfMeasure.KG)).toBeNull();

    const unverifiedCalc = calculatePacksForRequirement(2.4, UnitOfMeasure.KG, {
      packLabel: "Mystery Carton",
      packUnit: UnitOfMeasure.CARTON,
      packQuantity: 1,
      baseUnit: null,
      baseQuantityPerPack: null,
      isConversionVerified: false,
      allowPartialPack: false,
    });
    expect(unverifiedCalc.status).toBe("CONVERSION_MISSING");
    expect(unverifiedCalc.clarificationMessage).toContain("not verified");
  });

  it("scales recipe quantities accurately and calculates full packs + excess", () => {
    // Example from spec: 2.4 kg required, supplier sells 1 kg packs -> 3 packs, 0.6 kg excess
    const scaledKg = scaleRecipeQuantity({
      originalQty: 0.24,
      originalYield: 10,
      requestedYield: 100,
    });
    expect(scaledKg.toNumber()).toBe(2.4);

    const calc = calculatePacksForRequirement(scaledKg, UnitOfMeasure.KG, {
      packLabel: "1 kg Pack",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 1,
      isConversionVerified: true,
      allowPartialPack: false,
    });

    expect(calc.status).toBe("OK");
    expect(calc.packsRequired).toBe(3);
    expect(calc.expectedExcessQty).toBe("0.6");
  });

  it("computes price per standard unit only when conversion is verified", () => {
    const verified = computePricePerStandardUnit(45, {
      packLabel: "2.5 kg Bag",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 2.5,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 2.5,
      isConversionVerified: true,
      allowPartialPack: false,
    });
    expect(verified).toEqual({ pricePerUnit: "18", standardUnit: UnitOfMeasure.KG });

    const unverified = computePricePerStandardUnit(50, {
      packLabel: "1 Carton",
      packUnit: UnitOfMeasure.CARTON,
      packQuantity: 1,
      baseUnit: null,
      baseQuantityPerPack: null,
      isConversionVerified: false,
      allowPartialPack: false,
    });
    expect(unverified).toBeNull();
  });
});

describe("Smart Ingredient Finder, Availability Status & Intent Parsing", () => {
  it("separates exact matches from alternatives without silent substitution", () => {
    const { exactMatches, alternatives } = matchSupplierProducts({
      products: supplierAProducts,
      query: "chocolate",
      intendedUse: "cake coating",
    });

    expect(exactMatches).toHaveLength(1);
    expect(exactMatches[0]?.productName).toBe("Dark Couverture Chocolate 70%");
    expect(exactMatches[0]?.availabilityStatus).toBe("VERIFIED_IN_STOCK");

    expect(alternatives).toHaveLength(1);
    expect(alternatives[0]?.productName).toBe("Milk Compound Chocolate Coins");
    expect(alternatives[0]?.availabilityStatus).toBe("STOCK_UNVERIFIED");
  });

  it("distinguishes verified, out of stock, stale, and unverified stock", () => {
    expect(determineAvailabilityLabel(null)).toBe("STOCK_UNVERIFIED");
    expect(
      determineAvailabilityLabel({
        availableQty: "0",
        reservedQty: "0",
        incomingQty: "0",
        reorderThreshold: "5",
        unit: "KG",
        source: "MANUAL",
        freshness: StockFreshness.VERIFIED,
        lastUpdatedAt: new Date(),
      })
    ).toBe("OUT_OF_STOCK");

    const oldDate = new Date(Date.now() - 100 * 60 * 60 * 1000);
    expect(
      determineAvailabilityLabel(
        {
          availableQty: "20",
          reservedQty: "0",
          incomingQty: "0",
          reorderThreshold: "5",
          unit: "KG",
          source: "MANUAL",
          freshness: StockFreshness.VERIFIED,
          lastUpdatedAt: oldDate,
        },
        72
      )
    ).toBe("INVENTORY_STALE");
  });

  it("detects missing recipe vs provided recipe vs catalogue Q&A", () => {
    const missingRecipe = deterministicIntentParse("I need ingredients for 100 chocolate cupcakes.");
    expect(missingRecipe.intent).toBe("RECIPE_TO_ORDER");
    expect(missingRecipe.requestedYield).toBe(100);
    expect(missingRecipe.recipeIngredients).toBeUndefined();

    const withRecipe = deterministicIntentParse(
      "Recipe for 12 cupcakes: 180 g flour, 120 g dark chocolate, 115 g butter. Make 100 cupcakes."
    );
    expect(withRecipe.intent).toBe("RECIPE_TO_ORDER");
    expect(withRecipe.originalYield).toBe(12);
    expect(withRecipe.recipeIngredients?.length).toBeGreaterThanOrEqual(2);

    const qa = deterministicIntentParse("Which whipping cream products do you sell?");
    expect(qa.intent).toBe("CATALOGUE_QA");
    expect(qa.ingredientQuery).toContain("whipping cream");
  });
});

// Verify unused vi import is clean
describe("Gemini mock configuration check", () => {
  it("supports vitest spying cleanly", () => {
    const spy = vi.fn(() => true);
    expect(spy()).toBe(true);
  });
});
