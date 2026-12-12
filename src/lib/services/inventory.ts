import ExcelJS from "exceljs";
import Decimal from "decimal.js";
import {
  InventorySourceType,
  MovementType,
  StockFreshness,
  UnitOfMeasure,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { inventoryImportRowSchema } from "@/lib/validation/schemas";
import { parseUnitLabel } from "@/lib/services/units";

export interface CsvImportPreviewRow {
  rowNumber: number;
  sku: string;
  availableQty: number;
  reservedQty: number;
  incomingQty: number;
  reorderThreshold: number;
  unit: UnitOfMeasure;
  freshness: StockFreshness;
  matchedVariantId?: string;
  productName?: string;
  errors: string[];
  isDuplicateInFile: boolean;
}

export interface CsvImportPreviewResult {
  totalRows: number;
  validRows: CsvImportPreviewRow[];
  invalidRows: CsvImportPreviewRow[];
  unmatchedSkus: string[];
  duplicateSkus: string[];
}

export function computeStockFreshness(
  freshness: StockFreshness,
  lastUpdatedAt: Date,
  staleAfterHours = 72
): StockFreshness {
  if (freshness === StockFreshness.UNVERIFIED) return StockFreshness.UNVERIFIED;
  const ageHours = (Date.now() - lastUpdatedAt.getTime()) / (1000 * 60 * 60);
  if (ageHours > staleAfterHours) return StockFreshness.STALE;
  return freshness;
}

function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export async function parseInventoryFileRows(
  buffer: Buffer,
  filename: string
): Promise<Array<Record<string, string>>> {
  const lower = filename.toLowerCase();
  let matrix: string[][] = [];

  if (lower.endsWith(".csv")) {
    matrix = parseCsvText(buffer.toString("utf8"));
  } else if (lower.endsWith(".xlsx")) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error("Excel workbook contains no worksheets.");
    }
    worksheet.eachRow((row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cells[colNumber - 1] = cell.text?.trim() ?? String(cell.value ?? "").trim();
      });
      if (cells.some((c) => c !== "")) {
        matrix.push(cells);
      }
    });
  } else {
    throw new Error("Unsupported file format. Please upload a .csv or .xlsx file.");
  }

  if (matrix.length < 2) {
    throw new Error("File must contain a header row and at least one inventory row.");
  }

  const headers = (matrix[0] ?? []).map((h) => h.trim());
  const records: Array<Record<string, string>> = [];

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i] ?? [];
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = row[idx] ?? "";
    });
    records.push(obj);
  }

  return records;
}

export async function previewInventoryImport(params: {
  supplierId: string;
  rawRows: Array<Record<string, string>>;
  columnMapping?: Partial<Record<string, string>>;
}): Promise<CsvImportPreviewResult> {
  const mapCol = (row: Record<string, string>, target: string, aliases: string[]): string => {
    const mappedName = params.columnMapping?.[target];
    if (mappedName && row[mappedName] !== undefined) return row[mappedName];
    for (const key of Object.keys(row)) {
      const norm = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (aliases.includes(norm)) return row[key] ?? "";
    }
    return "";
  };

  const variants = await prisma.productVariant.findMany({
    where: { supplierId: params.supplierId },
    include: { product: { select: { name: true } } },
  });
  const variantBySku = new Map(variants.map((v) => [v.sku.toUpperCase(), v]));

  const seenSkus = new Set<string>();
  const duplicateSkus = new Set<string>();
  const unmatchedSkus = new Set<string>();
  const validRows: CsvImportPreviewRow[] = [];
  const invalidRows: CsvImportPreviewRow[] = [];

  params.rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const sku = mapCol(raw, "sku", ["sku", "productsku", "itemcode"]).trim();
    const availableStr = mapCol(raw, "availableQty", ["availableqty", "available", "qty", "stock", "quantity"]);
    const reservedStr = mapCol(raw, "reservedQty", ["reservedqty", "reserved"]) || "0";
    const incomingStr = mapCol(raw, "incomingQty", ["incomingqty", "incoming", "onorder"]) || "0";
    const thresholdStr = mapCol(raw, "reorderThreshold", ["reorderthreshold", "threshold", "minstock"]) || "0";
    const unitRaw = mapCol(raw, "unit", ["unit", "uom", "unitofmeasure"]) || "PACK";
    const freshnessRaw = (mapCol(raw, "freshness", ["freshness", "status"]) || "VERIFIED").toUpperCase();

    const parsedUnit = parseUnitLabel(unitRaw) ?? (unitRaw.toUpperCase() as UnitOfMeasure);
    const parsedFreshness: StockFreshness =
      freshnessRaw === "UNVERIFIED"
        ? StockFreshness.UNVERIFIED
        : freshnessRaw === "STALE"
          ? StockFreshness.STALE
          : StockFreshness.VERIFIED;

    const errors: string[] = [];
    const upperSku = sku.toUpperCase();
    const isDuplicateInFile = upperSku !== "" && seenSkus.has(upperSku);
    if (upperSku) {
      if (isDuplicateInFile) duplicateSkus.add(sku);
      seenSkus.add(upperSku);
    }

    const validation = inventoryImportRowSchema.safeParse({
      sku,
      availableQty: availableStr,
      reservedQty: reservedStr,
      incomingQty: incomingStr,
      reorderThreshold: thresholdStr,
      unit: parsedUnit,
      freshness: parsedFreshness,
    });

    if (!validation.success) {
      for (const issue of validation.error.issues) {
        errors.push(`${issue.path.join(".")}: ${issue.message}`);
      }
    }

    const matched = upperSku ? variantBySku.get(upperSku) : undefined;
    if (sku && !matched) {
      unmatchedSkus.add(sku);
      errors.push(`SKU "${sku}" does not match any product variant in your catalogue.`);
    }
    if (isDuplicateInFile) {
      errors.push(`Duplicate SKU "${sku}" detected within the uploaded file.`);
    }

    const rowResult: CsvImportPreviewRow = {
      rowNumber,
      sku,
      availableQty: Number(availableStr) || 0,
      reservedQty: Number(reservedStr) || 0,
      incomingQty: Number(incomingStr) || 0,
      reorderThreshold: Number(thresholdStr) || 0,
      unit: validation.success ? validation.data.unit : "PACK",
      freshness: parsedFreshness,
      matchedVariantId: matched?.id,
      productName: matched?.product.name,
      errors,
      isDuplicateInFile,
    };

    if (errors.length === 0 && matched) {
      validRows.push(rowResult);
    } else {
      invalidRows.push(rowResult);
    }
  });

  return {
    totalRows: params.rawRows.length,
    validRows,
    invalidRows,
    unmatchedSkus: Array.from(unmatchedSkus),
    duplicateSkus: Array.from(duplicateSkus),
  };
}

export async function applyInventoryRows(params: {
  supplierId: string;
  actorUserId: string;
  source: InventorySourceType;
  rows: Array<{
    variantId: string;
    sku: string;
    availableQty: number;
    reservedQty: number;
    incomingQty: number;
    reorderThreshold: number;
    unit: UnitOfMeasure;
    freshness: StockFreshness;
  }>;
  reason: string;
}): Promise<{ updatedCount: number; createdCount: number }> {
  let updatedCount = 0;
  let createdCount = 0;
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    for (const row of params.rows) {
      const existing = await tx.inventory.findUnique({
        where: { supplierId_variantId: { supplierId: params.supplierId, variantId: row.variantId } },
      });

      const prevAvailable = existing ? new Decimal(existing.availableQty.toString()) : new Decimal(0);
      const nextAvailable = new Decimal(row.availableQty);
      const delta = nextAvailable.minus(prevAvailable);

      const preserveReservations = params.source !== InventorySourceType.MANUAL;
      const reservedQty = preserveReservations
        ? existing
          ? Number(existing.reservedQty)
          : 0
        : row.reservedQty;

      const inv = await tx.inventory.upsert({
        where: { supplierId_variantId: { supplierId: params.supplierId, variantId: row.variantId } },
        update: {
          availableQty: row.availableQty,
          reservedQty,
          incomingQty: row.incomingQty,
          reorderThreshold: row.reorderThreshold,
          unit: row.unit,
          source: params.source,
          freshness: row.freshness,
          lastUpdatedAt: now,
          ...(params.source !== InventorySourceType.MANUAL ? { lastSyncedAt: now } : {}),
        },
        create: {
          supplierId: params.supplierId,
          variantId: row.variantId,
          sku: row.sku,
          availableQty: row.availableQty,
          reservedQty,
          incomingQty: row.incomingQty,
          reorderThreshold: row.reorderThreshold,
          unit: row.unit,
          source: params.source,
          freshness: row.freshness,
          lastUpdatedAt: now,
          ...(params.source !== InventorySourceType.MANUAL ? { lastSyncedAt: now } : {}),
        },
      });

      if (existing) updatedCount++;
      else createdCount++;

      await tx.inventoryMovement.create({
        data: {
          supplierId: params.supplierId,
          inventoryId: inv.id,
          variantId: row.variantId,
          type:
            params.source === InventorySourceType.CSV_EXCEL
              ? MovementType.IMPORT
              : params.source === InventorySourceType.SUPPLIER_API
                ? MovementType.API_SYNC
                : MovementType.ADJUSTMENT,
          source: params.source,
          quantityDelta: delta.toNumber(),
          previousAvailable: prevAvailable.toNumber(),
          newAvailable: nextAvailable.toNumber(),
          actorUserId: params.actorUserId,
          reason: params.reason,
        },
      });
    }
  });

  return { updatedCount, createdCount };
}

const externalInventoryPayloadSchema = z.object({
  items: z.array(
    z.object({
      sku: z.string().min(1),
      availableQty: z.coerce.number().min(0),
      reservedQty: z.coerce.number().min(0).optional().default(0),
      incomingQty: z.coerce.number().min(0).optional().default(0),
      reorderThreshold: z.coerce.number().min(0).optional().default(0),
      unit: z.string().min(1),
    })
  ),
});

/**
 * Method A: Configurable Supplier Inventory API Integration Adapter.
 * Uses documented JSON contract `{ items: [{ sku, availableQty, reservedQty, incomingQty, reorderThreshold, unit }] }`.
 */
export async function syncSupplierInventoryFromApi(params: {
  supplierId: string;
  actorUserId: string;
  inventoryApiUrl: string;
  inventoryApiAuthHeader?: string;
  dryRun?: boolean;
}) {
  const ssrf = await validateSafeExternalUrl(params.inventoryApiUrl);
  if (!ssrf.valid || !ssrf.normalizedUrl) {
    throw new Error(`Inventory API URL blocked by SSRF check: ${ssrf.reason}`);
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (params.inventoryApiAuthHeader) {
    headers["Authorization"] = params.inventoryApiAuthHeader;
  }

  const response = await fetch(ssrf.normalizedUrl, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    await prisma.supplier.update({
      where: { id: params.supplierId },
      data: {
        inventoryApiSyncStatus: `FAILED_HTTP_${response.status}`,
      },
    });
    throw new Error(`Supplier Inventory API returned HTTP ${response.status}`);
  }

  const rawJson = await response.json();
  const parsed = externalInventoryPayloadSchema.safeParse(rawJson);
  if (!parsed.success) {
    await prisma.supplier.update({
      where: { id: params.supplierId },
      data: { inventoryApiSyncStatus: "FAILED_INVALID_PAYLOAD" },
    });
    throw new Error("Supplier Inventory API response failed schema validation.");
  }

  const variants = await prisma.productVariant.findMany({
    where: { supplierId: params.supplierId },
  });
  const bySku = new Map(variants.map((v) => [v.sku.toUpperCase(), v]));

  const matchedRows: Array<{
    variantId: string;
    sku: string;
    availableQty: number;
    reservedQty: number;
    incomingQty: number;
    reorderThreshold: number;
    unit: UnitOfMeasure;
    freshness: StockFreshness;
  }> = [];
  const unmatchedSkus: string[] = [];

  for (const item of parsed.data.items) {
    const variant = bySku.get(item.sku.toUpperCase());
    if (!variant) {
      unmatchedSkus.push(item.sku);
      continue;
    }
    matchedRows.push({
      variantId: variant.id,
      sku: variant.sku,
      availableQty: item.availableQty,
      reservedQty: item.reservedQty,
      incomingQty: item.incomingQty,
      reorderThreshold: item.reorderThreshold,
      unit: parseUnitLabel(item.unit) ?? "PACK",
      freshness: StockFreshness.VERIFIED,
    });
  }

  if (params.dryRun) {
    return {
      dryRun: true,
      matchedCount: matchedRows.length,
      unmatchedSkus,
      preview: matchedRows,
    };
  }

  const result = await applyInventoryRows({
    supplierId: params.supplierId,
    actorUserId: params.actorUserId,
    source: InventorySourceType.SUPPLIER_API,
    rows: matchedRows,
    reason: `Synchronized via Supplier Inventory API (${ssrf.hostname})`,
  });

  await prisma.supplier.update({
    where: { id: params.supplierId },
    data: {
      inventoryApiUrl: ssrf.normalizedUrl,
      inventoryApiSyncStatus: "SYNCED",
      inventoryApiLastSyncAt: new Date(),
    },
  });

  return {
    dryRun: false,
    matchedCount: matchedRows.length,
    unmatchedSkus,
    ...result,
  };
}
