"use client";

import { useEffect, useState } from "react";
import { FileSpreadsheet, RefreshCw, Save, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface InventoryRow {
  id: string;
  sku: string;
  availableQty: string;
  reservedQty: string;
  incomingQty: string;
  reorderThreshold: string;
  unit: string;
  source: string;
  freshness: string;
  computedFreshness: string;
  lastUpdatedAt: string;
  variant: {
    id: string;
    sku: string;
    name: string;
    product: { name: string };
  };
}

interface VariantOption {
  id: string;
  sku: string;
  name: string;
  product: { name: string };
}

interface PreviewResult {
  totalRows: number;
  validRows: Array<{
    rowNumber: number;
    sku: string;
    productName?: string;
    availableQty: number;
    unit: string;
    freshness: string;
  }>;
  invalidRows: Array<{
    rowNumber: number;
    sku: string;
    errors: string[];
  }>;
  unmatchedSkus: string[];
  duplicateSkus: string[];
}

export default function InventoryPage() {
  const [inventories, setInventories] = useState<InventoryRow[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [apiConfig, setApiConfig] = useState({
    inventoryApiUrl: "",
    inventoryApiSyncStatus: "NOT_CONFIGURED",
    inventoryApiLastSyncAt: null as string | null,
  });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Manual form state
  const [manual, setManual] = useState({
    variantId: "",
    availableQty: "25",
    reservedQty: "0",
    incomingQty: "0",
    reorderThreshold: "5",
    unit: "PACK",
    freshness: "VERIFIED",
    notes: "",
  });

  // CSV/Excel state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [columnMapping, setColumnMapping] = useState({ sku: "", availableQty: "", unit: "" });
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [importing, setImporting] = useState(false);

  // API sync state
  const [apiUrl, setApiUrl] = useState("");
  const [apiAuthHeader, setApiAuthHeader] = useState("");

  async function loadInventory() {
    setLoading(true);
    try {
      const res = await fetch("/api/supplier/inventory");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load inventory");
      setInventories(data.inventories || []);
      setVariants(data.variants || []);
      if (data.variants?.[0]?.id && !manual.variantId) {
        setManual((m) => ({ ...m, variantId: data.variants[0].id }));
      }
      if (data.apiConfig) {
        setApiConfig(data.apiConfig);
        if (data.apiConfig.inventoryApiUrl) setApiUrl(data.apiConfig.inventoryApiUrl);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error loading inventory");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInventory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleManualSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await fetch("/api/supplier/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        variantId: manual.variantId,
        availableQty: Number(manual.availableQty),
        reservedQty: Number(manual.reservedQty),
        incomingQty: Number(manual.incomingQty),
        reorderThreshold: Number(manual.reorderThreshold),
        unit: manual.unit,
        freshness: manual.freshness,
        notes: manual.notes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to update inventory");
      return;
    }
    setMessage("Manual inventory updated and logged to movement history.");
    await loadInventory();
  }

  async function handleImport(mode: "preview" | "commit") {
    if (!selectedFile) {
      setError("Please select a .csv or .xlsx inventory file first.");
      return;
    }
    setImporting(true);
    setError(null);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("mode", mode);
      const activeMap: Record<string, string> = {};
      if (columnMapping.sku) activeMap.sku = columnMapping.sku;
      if (columnMapping.availableQty) activeMap.availableQty = columnMapping.availableQty;
      if (columnMapping.unit) activeMap.unit = columnMapping.unit;
      if (Object.keys(activeMap).length > 0) {
        fd.append("columnMapping", JSON.stringify(activeMap));
      }

      const res = await fetch("/api/supplier/inventory/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.preview) setPreview(data.preview);
        throw new Error(data.error || "Import failed");
      }
      setPreview(data.preview);
      if (mode === "commit") {
        setMessage(
          `Import committed: ${data.summary.updatedCount} updated, ${data.summary.createdCount} created.`
        );
        await loadInventory();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "CSV/Excel import error");
    } finally {
      setImporting(false);
    }
  }

  async function handleApiSync(dryRun: boolean) {
    setError(null);
    setMessage(null);
    const res = await fetch("/api/supplier/inventory/sync-api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inventoryApiUrl: apiUrl,
        inventoryApiAuthHeader: apiAuthHeader,
        dryRun,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Supplier Inventory API sync failed");
      return;
    }
    setMessage(
      dryRun
        ? `Dry-run validated: ${data.result.matchedCount} SKUs matched, ${data.result.unmatchedSkus.length} unmatched.`
        : `API Sync completed: ${data.result.updatedCount} updated, ${data.result.createdCount} created.`
    );
    await loadInventory();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Inventory Intelligence</h1>
        <p className="text-sm text-[#7A4A3A]">
          All three inventory methods: Manual Dashboard, CSV/Excel Import, and Documented Supplier
          Inventory API Integration.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-[#8F2D22]/40 bg-[#8F2D22]/10 p-3 text-sm text-[#8F2D22]">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-[#5D7A4A]/40 bg-[#5D7A4A]/10 p-3 text-sm text-[#3B522D]">
          {message}
        </div>
      )}

      <Tabs defaultValue="manual">
        <TabsList>
          <TabsTrigger value="manual">Method C: Manual Dashboard</TabsTrigger>
          <TabsTrigger value="import">Method B: CSV / Excel Import</TabsTrigger>
          <TabsTrigger value="api">Method A: Supplier Inventory API</TabsTrigger>
        </TabsList>

        {/* METHOD C — MANUAL INVENTORY */}
        <TabsContent value="manual" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Update Inventory Record</CardTitle>
              <CardDescription>
                Track SKU, available, reserved, incoming, threshold, unit, source, and freshness.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleManualSave} className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Product Variant (SKU)</Label>
                  <select
                    className="flex h-10 w-full rounded-md border border-[#B98B6A] bg-[#F7F2EC] px-3 text-sm"
                    value={manual.variantId}
                    onChange={(e) => setManual({ ...manual, variantId: e.target.value })}
                    required
                  >
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.sku} — {v.product.name} ({v.name})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Available Qty</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={manual.availableQty}
                    onChange={(e) => setManual({ ...manual, availableQty: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Unit</Label>
                  <select
                    className="flex h-10 w-full rounded-md border border-[#B98B6A] bg-[#F7F2EC] px-3 text-sm"
                    value={manual.unit}
                    onChange={(e) => setManual({ ...manual, unit: e.target.value })}
                  >
                    <option value="PACK">PACK</option>
                    <option value="KG">KG</option>
                    <option value="G">G</option>
                    <option value="LITRE">LITRE</option>
                    <option value="ML">ML</option>
                    <option value="PIECE">PIECE</option>
                    <option value="BOX">BOX</option>
                    <option value="CARTON">CARTON</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Reserved Qty</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={manual.reservedQty}
                    onChange={(e) => setManual({ ...manual, reservedQty: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Incoming Qty</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={manual.incomingQty}
                    onChange={(e) => setManual({ ...manual, incomingQty: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Reorder Threshold</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={manual.reorderThreshold}
                    onChange={(e) => setManual({ ...manual, reorderThreshold: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Stock Freshness</Label>
                  <select
                    className="flex h-10 w-full rounded-md border border-[#B98B6A] bg-[#F7F2EC] px-3 text-sm"
                    value={manual.freshness}
                    onChange={(e) => setManual({ ...manual, freshness: e.target.value })}
                  >
                    <option value="VERIFIED">VERIFIED</option>
                    <option value="UNVERIFIED">UNVERIFIED</option>
                    <option value="STALE">STALE</option>
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <Button type="submit" disabled={variants.length === 0}>
                    <Save className="h-4 w-4" /> Save Inventory Update
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-40 animate-pulse rounded-xl bg-[#E9D8C6]" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU &amp; Product</TableHead>
                  <TableHead>Available</TableHead>
                  <TableHead>Reserved / Incoming</TableHead>
                  <TableHead>Reorder Min</TableHead>
                  <TableHead>Source &amp; Freshness</TableHead>
                  <TableHead>Last Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inventories.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-[#7A4A3A]">
                      No inventory records yet. Catalogue items without inventory remain Stock
                      Unverified.
                    </TableCell>
                  </TableRow>
                ) : (
                  inventories.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell>
                        <div className="font-semibold">{inv.variant.product.name}</div>
                        <div className="font-mono text-xs text-[#7A4A3A]">{inv.sku}</div>
                      </TableCell>
                      <TableCell className="font-semibold">
                        {inv.availableQty} {inv.unit}
                      </TableCell>
                      <TableCell className="text-xs">
                        {inv.reservedQty} reserved / {inv.incomingQty} incoming
                      </TableCell>
                      <TableCell>
                        {inv.reorderThreshold} {inv.unit}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Badge variant="outline">{inv.source}</Badge>
                          <Badge
                            variant={
                              inv.computedFreshness === "VERIFIED"
                                ? "success"
                                : inv.computedFreshness === "STALE"
                                  ? "warning"
                                  : "danger"
                            }
                          >
                            {inv.computedFreshness}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {new Date(inv.lastUpdatedAt).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        {/* METHOD B — CSV / EXCEL IMPORT */}
        <TabsContent value="import" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-[#7A4A3A]" />
                CSV / Excel Inventory Import
              </CardTitle>
              <CardDescription>
                Upload a `.csv` or `.xlsx` file with columns `sku`, `availableQty`, `reservedQty`,
                `incomingQty`, `reorderThreshold`, `unit`, `freshness` (or supply custom column
                mappings below).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Custom SKU Column Name (optional)</Label>
                  <Input
                    value={columnMapping.sku}
                    onChange={(e) => setColumnMapping({ ...columnMapping, sku: e.target.value })}
                    placeholder="e.g. item_code"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Custom Qty Column Name (optional)</Label>
                  <Input
                    value={columnMapping.availableQty}
                    onChange={(e) =>
                      setColumnMapping({ ...columnMapping, availableQty: e.target.value })
                    }
                    placeholder="e.g. on_hand"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Custom Unit Column Name (optional)</Label>
                  <Input
                    value={columnMapping.unit}
                    onChange={(e) => setColumnMapping({ ...columnMapping, unit: e.target.value })}
                    placeholder="e.g. uom"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => {
                    setSelectedFile(e.target.files?.[0] ?? null);
                    setPreview(null);
                  }}
                  className="max-w-sm"
                />
                <Button
                  variant="outline"
                  onClick={() => handleImport("preview")}
                  disabled={importing}
                >
                  <Upload className="h-4 w-4" /> Preview &amp; Validate
                </Button>
                <Button
                  onClick={() => handleImport("commit")}
                  disabled={importing || !preview || preview.validRows.length === 0}
                >
                  Commit Valid Rows ({preview?.validRows.length ?? 0})
                </Button>
              </div>

              {preview && (
                <div className="space-y-3 rounded-lg border border-[#D9C3AE] bg-[#F7F2EC] p-4 text-sm">
                  <div className="flex flex-wrap gap-3 font-medium">
                    <span>Total Rows: {preview.totalRows}</span>
                    <span className="text-[#3B522D]">Valid: {preview.validRows.length}</span>
                    <span className="text-[#8F2D22]">Invalid/Unmatched: {preview.invalidRows.length}</span>
                    <span>Duplicates: {preview.duplicateSkus.length}</span>
                  </div>

                  {preview.invalidRows.length > 0 && (
                    <div className="space-y-1 rounded bg-[#8F2D22]/10 p-3 text-xs text-[#8F2D22]">
                      <div className="font-semibold">Validation Errors:</div>
                      {preview.invalidRows.map((r) => (
                        <div key={r.rowNumber}>
                          Row {r.rowNumber} ({r.sku || "missing SKU"}): {r.errors.join("; ")}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* METHOD A — SUPPLIER API INTEGRATION */}
        <TabsContent value="api">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5 text-[#7A4A3A]" />
                Supplier Inventory API Integration
              </CardTitle>
              <CardDescription>
                Connect your documented supplier ERP/inventory JSON endpoint returning{" "}
                <code>{"{ items: [{ sku, availableQty, reservedQty, incomingQty, reorderThreshold, unit }] }"}</code>.
                Protected by SSRF validation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-xs text-[#7A4A3A]">
                Status: <Badge variant="outline">{apiConfig.inventoryApiSyncStatus}</Badge> &bull;
                Last Sync:{" "}
                {apiConfig.inventoryApiLastSyncAt
                  ? new Date(apiConfig.inventoryApiLastSyncAt).toLocaleString()
                  : "Never"}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Supplier Inventory API Endpoint URL</Label>
                  <Input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="https://erp.yoursupplier.com/api/v1/inventory"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Authorization Header (optional, server-side only)</Label>
                  <Input
                    type="password"
                    value={apiAuthHeader}
                    onChange={(e) => setApiAuthHeader(e.target.value)}
                    placeholder="Bearer your-supplier-api-token"
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => handleApiSync(true)} disabled={!apiUrl}>
                  Validate &amp; Dry-Run
                </Button>
                <Button onClick={() => handleApiSync(false)} disabled={!apiUrl}>
                  Sync Inventory Now
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
