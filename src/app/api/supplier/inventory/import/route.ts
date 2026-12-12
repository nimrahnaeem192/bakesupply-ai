import { NextRequest, NextResponse } from "next/server";
import { InventorySourceType, UserRole } from "@prisma/client";
import {
  assertHasRole,
  requireSession,
  resolveAuthorizedSupplierId,
} from "@/lib/security/tenant";
import { recordAuditLog } from "@/lib/security/audit";
import { handleApiError } from "@/lib/security/http";
import {
  applyInventoryRows,
  parseInventoryFileRows,
  previewInventoryImport,
} from "@/lib/services/inventory";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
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

    const formData = await req.formData();
    const file = formData.get("file");
    const mode = String(formData.get("mode") ?? "preview");
    const mappingRaw = formData.get("columnMapping");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No CSV or Excel file uploaded." }, { status: 400 });
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".csv") && !lowerName.endsWith(".xlsx")) {
      return NextResponse.json(
        { error: "Only .csv and .xlsx inventory files are supported." },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "Inventory file exceeds 5 MB maximum limit." },
        { status: 400 }
      );
    }

    let columnMapping: Partial<Record<string, string>> | undefined;
    if (typeof mappingRaw === "string" && mappingRaw.trim() !== "") {
      columnMapping = JSON.parse(mappingRaw) as Partial<Record<string, string>>;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const rawRows = await parseInventoryFileRows(buffer, file.name);
    const preview = await previewInventoryImport({
      supplierId,
      rawRows,
      columnMapping,
    });

    if (mode !== "commit") {
      return NextResponse.json({ mode: "preview", preview });
    }

    if (preview.validRows.length === 0) {
      return NextResponse.json(
        { error: "No valid inventory rows to import.", preview },
        { status: 400 }
      );
    }

    const commitSummary = await applyInventoryRows({
      supplierId,
      actorUserId: session.userId,
      source: InventorySourceType.CSV_EXCEL,
      rows: preview.validRows.map((r) => ({
        variantId: r.matchedVariantId!,
        sku: r.sku,
        availableQty: r.availableQty,
        reservedQty: r.reservedQty,
        incomingQty: r.incomingQty,
        reorderThreshold: r.reorderThreshold,
        unit: r.unit,
        freshness: r.freshness,
      })),
      reason: `CSV/Excel import (${file.name})`,
    });

    await recordAuditLog({
      supplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "INVENTORY_FILE_IMPORTED",
      resourceType: "Inventory",
      details: {
        filename: file.name,
        validCount: preview.validRows.length,
        invalidCount: preview.invalidRows.length,
        ...commitSummary,
      },
    });

    return NextResponse.json({
      mode: "commit",
      preview,
      summary: commitSummary,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
