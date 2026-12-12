"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";

interface ProductRow {
  id: string;
  name: string;
  description: string | null;
  sourceUrl: string | null;
  crawlStatus: string | null;
  approvalStatus: "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "ARCHIVED";
  isEnabled: boolean;
  category: { name: string } | null;
  brand: { name: string } | null;
  variants: Array<{
    id: string;
    sku: string;
    name: string;
    packSizes: Array<{ label: string; isConversionVerified: boolean }>;
    supplierPrices: Array<{ publishedPrice: string; currency: string }>;
    inventory: { availableQty: string; unit: string; freshness: string } | null;
  }>;
}

export default function ProductCataloguePage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [filter, setFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    categoryName: "",
    brandName: "",
    description: "",
    intendedUses: "",
    sku: "",
    packLabel: "1 kg Pack",
    packUnit: "KG",
    packQuantity: "1",
    baseUnit: "KG",
    baseQuantityPerPack: "1",
    isConversionVerified: true,
    publishedPrice: "12.50",
  });

  async function loadProducts() {
    setLoading(true);
    try {
      const res = await fetch("/api/supplier/products");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load products");
      setProducts(data.products || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load catalogue");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/supplier/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        categoryName: form.categoryName,
        brandName: form.brandName,
        description: form.description,
        intendedUses: form.intendedUses
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        sku: form.sku,
        packLabel: form.packLabel,
        packUnit: form.packUnit,
        packQuantity: Number(form.packQuantity),
        baseUnit: form.baseUnit || null,
        baseQuantityPerPack: form.baseQuantityPerPack ? Number(form.baseQuantityPerPack) : null,
        isConversionVerified: form.isConversionVerified,
        publishedPrice: Number(form.publishedPrice),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create product");
      return;
    }
    setShowForm(false);
    setForm({
      name: "",
      categoryName: "",
      brandName: "",
      description: "",
      intendedUses: "",
      sku: "",
      packLabel: "1 kg Pack",
      packUnit: "KG",
      packQuantity: "1",
      baseUnit: "KG",
      baseQuantityPerPack: "1",
      isConversionVerified: true,
      publishedPrice: "12.50",
    });
    await loadProducts();
  }

  async function handleReview(productId: string, approvalStatus: "APPROVED" | "REJECTED") {
    const res = await fetch(`/api/supplier/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        approvalStatus,
        isEnabled: approvalStatus === "APPROVED",
      }),
    });
    if (res.ok) {
      await loadProducts();
    }
  }

  const visibleProducts =
    filter === "ALL" ? products : products.filter((p) => p.approvalStatus === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#4B2E2A]">Product Catalogue</h1>
          <p className="text-sm text-[#7A4A3A]">
            Review extracted Olostep products before publishing. Catalogue listing never implies
            stock availability.
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus className="h-4 w-4" />
          Add Product
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-[#8F2D22]/40 bg-[#8F2D22]/10 p-3 text-sm text-[#8F2D22]">
          {error}
        </div>
      )}

      {showForm && (
        <Card className="border-[#B98B6A]">
          <CardHeader>
            <CardTitle>Create Catalogue Product</CardTitle>
            <CardDescription>Added strictly to your supplier tenant workspace.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProduct} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Product Name *</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>SKU *</Label>
                <Input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="AC-VANILLA-1L" />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input value={form.categoryName} onChange={(e) => setForm({ ...form, categoryName: e.target.value })} placeholder="Chocolate & Couverture" />
              </div>
              <div className="space-y-1.5">
                <Label>Brand</Label>
                <Input value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} placeholder="Callebaut" />
              </div>
              <div className="space-y-1.5">
                <Label>Pack Label *</Label>
                <Input required value={form.packLabel} onChange={(e) => setForm({ ...form, packLabel: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Published Price (USD) *</Label>
                <Input type="number" step="0.01" required value={form.publishedPrice} onChange={(e) => setForm({ ...form, publishedPrice: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Pack Unit</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-[#B98B6A] bg-[#F7F2EC] px-3 text-sm"
                  value={form.packUnit}
                  onChange={(e) => setForm({ ...form, packUnit: e.target.value })}
                >
                  <option value="KG">KG</option>
                  <option value="G">G</option>
                  <option value="LITRE">LITRE</option>
                  <option value="ML">ML</option>
                  <option value="PIECE">PIECE</option>
                  <option value="BOX">BOX</option>
                  <option value="CARTON">CARTON</option>
                  <option value="PACK">PACK</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Base Qty per Pack (for verified conversions)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.baseQuantityPerPack}
                  onChange={(e) => setForm({ ...form, baseQuantityPerPack: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Intended Uses (comma separated)</Label>
                <Input
                  value={form.intendedUses}
                  onChange={(e) => setForm({ ...form, intendedUses: e.target.value })}
                  placeholder="cake coating, glazing, ganache"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-2 sm:col-span-2">
                <input
                  id="convVerified"
                  type="checkbox"
                  checked={form.isConversionVerified}
                  onChange={(e) => setForm({ ...form, isConversionVerified: e.target.checked })}
                />
                <Label htmlFor="convVerified">Pack conversion is verified</Label>
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit">Save Product</Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {["ALL", "APPROVED", "PENDING_REVIEW", "REJECTED"].map((status) => (
          <Button
            key={status}
            size="sm"
            variant={filter === status ? "default" : "outline"}
            onClick={() => setFilter(status)}
          >
            {status.replace("_", " ")}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl bg-[#E9D8C6]" />
      ) : visibleProducts.length === 0 ? (
        <Card className="bg-[#F7F2EC]">
          <CardContent className="py-10 text-center text-sm text-[#7A4A3A]">
            No products match this filter yet. Add a product manually or run an Olostep crawl.
          </CardContent>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>SKU / Pack</TableHead>
              <TableHead>Published Price</TableHead>
              <TableHead>Inventory (Separate)</TableHead>
              <TableHead>Review Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleProducts.map((p) => {
              const v = p.variants[0];
              const price = v?.supplierPrices[0]?.publishedPrice;
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-xs text-[#7A4A3A]">
                      {p.brand?.name || "Unbranded"} &bull; {p.category?.name || "Uncategorized"}
                    </div>
                    {p.sourceUrl && (
                      <a
                        href={p.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs text-[#7A4A3A] underline"
                      >
                        Source <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="font-mono text-xs">{v?.sku || "—"}</div>
                    <div className="text-xs text-[#7A4A3A]">{v?.packSizes[0]?.label || "—"}</div>
                  </TableCell>
                  <TableCell>{formatCurrency(price)}</TableCell>
                  <TableCell>
                    {v?.inventory ? (
                      <Badge variant={v.inventory.freshness === "VERIFIED" ? "success" : "warning"}>
                        {v.inventory.availableQty} {v.inventory.unit} ({v.inventory.freshness})
                      </Badge>
                    ) : (
                      <Badge variant="outline">Stock Unverified</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        p.approvalStatus === "APPROVED"
                          ? "success"
                          : p.approvalStatus === "PENDING_REVIEW"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {p.approvalStatus}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-1.5">
                      {p.approvalStatus !== "APPROVED" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleReview(p.id, "APPROVED")}
                        >
                          <Check className="h-3.5 w-3.5" /> Approve
                        </Button>
                      )}
                      {p.approvalStatus !== "REJECTED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleReview(p.id, "REJECTED")}
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
