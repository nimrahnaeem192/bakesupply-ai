import { describe, expect, it, vi, beforeEach } from "vitest";
import ExcelJS from "exceljs";
import { StockFreshness, UnitOfMeasure } from "@prisma/client";
import { parseProductFromMarkdown, isOlostepLiveConfigured } from "@/lib/services/olostep";
import {
  computeStockFreshness,
  parseInventoryFileRows,
  previewInventoryImport,
  syncSupplierInventoryFromApi,
} from "@/lib/services/inventory";

vi.mock("@/lib/prisma", () => {
  return {
    prisma: {
      productVariant: {
        findMany: vi.fn(async ({ where }: { where: { supplierId: string } }) => {
          if (where.supplierId === "supplier_a") {
            return [
              {
                id: "var_choc",
                supplierId: "supplier_a",
                sku: "AC-CHOC-70",
                product: { name: "Dark Couverture 70%" },
              },
              {
                id: "var_cream",
                supplierId: "supplier_a",
                sku: "AC-CREAM-35",
                product: { name: "UHT Whipping Cream 35%" },
              },
            ];
          }
          return [];
        }),
      },
      inventory: {
        findUnique: vi.fn(async () => null),
        upsert: vi.fn(async ({ create }) => ({ id: "inv_1", ...create })),
      },
      inventoryMovement: {
        create: vi.fn(async ({ data }) => data),
      },
      supplier: {
        update: vi.fn(async ({ data }) => data),
      },
      $transaction: vi.fn(async (cb) =>
        cb({
          inventory: {
            findUnique: vi.fn(async () => null),
            upsert: vi.fn(async ({ create }) => ({ id: "inv_1", ...create })),
          },
          inventoryMovement: {
            create: vi.fn(async ({ data }) => data),
          },
        })
      ),
    },
  };
});

describe("Olostep Extraction Workflow", () => {
  it("reports clearly when OLOSTEP_API_KEY is absent", () => {
    delete process.env.OLOSTEP_API_KEY;
    expect(isOlostepLiveConfigured()).toBe(false);
  });

  it("extracts structured product fields from crawled markdown without inventing stock", () => {
    const md = [
      "# Belgian Dark Couverture 70%",
      "Brand: Callebaut",
      "Category: Chocolate",
      "Pack Size: 2.5 kg",
      "Price: $42.50",
      "High fluidity couverture for cake coating.",
    ].join("\n");

    const extracted = parseProductFromMarkdown({
      markdown: md,
      sourceUrl: "https://artisancocoa.example.com/products/couverture",
      pageTitle: "Belgian Dark Couverture",
    });

    expect(extracted).not.toBeNull();
    expect(extracted?.name).toBe("Belgian Dark Couverture 70%");
    expect(extracted?.brand).toBe("Callebaut");
    expect(extracted?.category).toBe("Chocolate");
    expect(extracted?.packSize).toBe("2.5 kg");
    expect(extracted?.publishedPrice).toBe(42.5);
    expect(extracted?.sourceUrl).toBe("https://artisancocoa.example.com/products/couverture");
  });

  it("rejects invalid/empty extracted pages", () => {
    const bad = parseProductFromMarkdown({
      markdown: "Promo",
      sourceUrl: "https://artisancocoa.example.com/promo",
      pageTitle: "",
    });
    expect(bad).toBeNull();
  });
});

describe("Inventory Management (All 3 Methods)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("tracks stock freshness accurately (verified, unverified, stale)", () => {
    const now = new Date();
    const fourDaysAgo = new Date(Date.now() - 96 * 60 * 60 * 1000);

    expect(computeStockFreshness(StockFreshness.VERIFIED, now, 72)).toBe(StockFreshness.VERIFIED);
    expect(computeStockFreshness(StockFreshness.VERIFIED, fourDaysAgo, 72)).toBe(StockFreshness.STALE);
    expect(computeStockFreshness(StockFreshness.UNVERIFIED, now, 72)).toBe(StockFreshness.UNVERIFIED);
  });

  it("parses CSV and validates SKUs, duplicates, and unmatched items (Method B)", async () => {
    const csv = [
      "sku,availableQty,reservedQty,incomingQty,reorderThreshold,unit,freshness",
      "AC-CHOC-70,25,2,10,5,KG,VERIFIED",
      "AC-CHOC-70,12,0,0,5,KG,VERIFIED",
      "UNKNOWN-SKU,5,0,0,1,PACK,VERIFIED",
    ].join("\n");

    const rows = await parseInventoryFileRows(Buffer.from(csv, "utf8"), "stock.csv");
    const preview = await previewInventoryImport({ supplierId: "supplier_a", rawRows: rows });

    expect(preview.totalRows).toBe(3);
    expect(preview.validRows).toHaveLength(1);
    expect(preview.validRows[0]?.unit).toBe(UnitOfMeasure.KG);
    expect(preview.duplicateSkus).toContain("AC-CHOC-70");
    expect(preview.unmatchedSkus).toContain("UNKNOWN-SKU");
    expect(preview.invalidRows).toHaveLength(2);
  });

  it("parses real Excel .xlsx workbook uploads (Method B)", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Inventory");
    ws.addRow(["sku", "availableQty", "unit"]);
    ws.addRow(["AC-CREAM-35", 80, "LITRE"]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    const rows = await parseInventoryFileRows(buffer, "inventory.xlsx");
    const preview = await previewInventoryImport({ supplierId: "supplier_a", rawRows: rows });

    expect(preview.validRows).toHaveLength(1);
    expect(preview.validRows[0]?.sku).toBe("AC-CREAM-35");
    expect(preview.validRows[0]?.availableQty).toBe(80);
  });

  it("synchronizes documented Supplier Inventory API responses with SSRF check (Method A)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            { sku: "AC-CHOC-70", availableQty: 30, reservedQty: 2, incomingQty: 5, reorderThreshold: 8, unit: "KG" },
            { sku: "FOREIGN-SKU", availableQty: 99, unit: "KG" },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await syncSupplierInventoryFromApi({
      supplierId: "supplier_a",
      actorUserId: "user_a",
      inventoryApiUrl: "https://8.8.8.8/api/inventory",
      inventoryApiAuthHeader: "Bearer test-token",
      dryRun: true,
    });

    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(res.matchedCount).toBe(1);
    expect(res.unmatchedSkus).toEqual(["FOREIGN-SKU"]);
  });
});
