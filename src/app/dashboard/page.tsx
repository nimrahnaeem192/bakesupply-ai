"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  ClipboardList,
  MessageSquare,
  Package,
  ShoppingCart,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface OverviewData {
  supplier: {
    id: string;
    slug: string;
    businessName: string;
    chatbotName: string;
  } | null;
  metrics: {
    totalProducts: number;
    approvedProducts: number;
    pendingReviewProducts: number;
    totalCustomers: number;
    totalEnquiries: number;
    pendingEnquiries: number;
    totalOrders: number;
    confirmedOrders: number;
    lowStockCount: number;
    totalChatInteractions: number;
  };
  lowStockAlerts: Array<{
    sku: string;
    productName: string;
    availableQty: string;
    reorderThreshold: string;
    unit: string;
    freshness: string;
  }>;
}

export default function DashboardOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/supplier/overview")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load overview");
        return json;
      })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Error"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-[#E9D8C6]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-[#E9D8C6]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="border-[#8F2D22]/40 bg-[#E9D8C6]">
        <CardHeader>
          <CardTitle className="text-[#8F2D22]">Failed to Load Overview</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const m = data.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#4B2E2A]">Workspace Overview</h1>
          <p className="text-sm text-[#7A4A3A]">
            Live persisted summary for {data.supplier?.businessName}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/catalogue">
            <Button size="sm">Manage Catalogue</Button>
          </Link>
          <Link href="/dashboard/inventory">
            <Button variant="secondary" size="sm">
              Update Inventory
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Approved Products</CardTitle>
            <Package className="h-4 w-4 text-[#7A4A3A]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{m.approvedProducts}</div>
            <p className="text-xs text-[#7A4A3A]">
              {m.totalProducts} total &bull; {m.pendingReviewProducts} pending review
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Bakery Customers</CardTitle>
            <Users className="h-4 w-4 text-[#7A4A3A]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{m.totalCustomers}</div>
            <p className="text-xs text-[#7A4A3A]">Tenant-isolated customer accounts</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Enquiries &amp; Orders</CardTitle>
            <ShoppingCart className="h-4 w-4 text-[#7A4A3A]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {m.totalEnquiries} / {m.totalOrders}
            </div>
            <p className="text-xs text-[#7A4A3A]">
              {m.pendingEnquiries} pending enquiries &bull; {m.confirmedOrders} confirmed orders
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">AI Chatbot Queries</CardTitle>
            <MessageSquare className="h-4 w-4 text-[#7A4A3A]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{m.totalChatInteractions}</div>
            <p className="text-xs text-[#7A4A3A]">Bot: {data.supplier?.chatbotName}</p>
          </CardContent>
        </Card>
      </div>

      {/* Alerts & Actions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="bg-[#F7F2EC]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-[#7A4A3A]" />
              Low Stock &amp; Reorder Alerts ({data.lowStockAlerts.length})
            </CardTitle>
            <CardDescription>
              Verified inventory items at or below reorder threshold.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.lowStockAlerts.length === 0 ? (
              <p className="text-sm text-[#7A4A3A]">All tracked inventory items are above threshold.</p>
            ) : (
              <div className="space-y-2">
                {data.lowStockAlerts.map((alert) => (
                  <div
                    key={alert.sku}
                    className="flex items-center justify-between rounded-lg border border-[#D9C3AE] bg-[#E9D8C6]/60 px-3 py-2 text-sm"
                  >
                    <div>
                      <div className="font-medium text-[#4B2E2A]">{alert.productName}</div>
                      <div className="text-xs text-[#7A4A3A]">
                        SKU: {alert.sku} &bull; Threshold: {alert.reorderThreshold} {alert.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={alert.freshness === "VERIFIED" ? "warning" : "danger"}>
                        {alert.availableQty} {alert.unit}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-[#F7F2EC]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Boxes className="h-4 w-4 text-[#7A4A3A]" />
              Quick Supplier Workflows
            </CardTitle>
            <CardDescription>
              Manage catalogue extraction, inventory sync, and customer enquiries.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Link
              href="/dashboard/websites"
              className="rounded-lg border border-[#D9C3AE] bg-[#E9D8C6]/60 p-3 hover:bg-[#E9D8C6]"
            >
              <div className="font-semibold text-sm">1. Olostep Crawl</div>
              <p className="text-xs text-[#7A4A3A]">Extract products from your website URL.</p>
            </Link>
            <Link
              href="/dashboard/catalogue"
              className="rounded-lg border border-[#D9C3AE] bg-[#E9D8C6]/60 p-3 hover:bg-[#E9D8C6]"
            >
              <div className="font-semibold text-sm">2. Review &amp; Approve</div>
              <p className="text-xs text-[#7A4A3A]">{m.pendingReviewProducts} items awaiting review.</p>
            </Link>
            <Link
              href="/dashboard/inventory"
              className="rounded-lg border border-[#D9C3AE] bg-[#E9D8C6]/60 p-3 hover:bg-[#E9D8C6]"
            >
              <div className="font-semibold text-sm">3. Sync Inventory</div>
              <p className="text-xs text-[#7A4A3A]">API, CSV/Excel import, or manual edit.</p>
            </Link>
            <Link
              href="/dashboard/enquiries"
              className="rounded-lg border border-[#D9C3AE] bg-[#E9D8C6]/60 p-3 hover:bg-[#E9D8C6]"
            >
              <div className="flex items-center gap-1.5 font-semibold text-sm">
                <ClipboardList className="h-3.5 w-3.5" /> 4. Enquiries
              </div>
              <p className="text-xs text-[#7A4A3A]">{m.pendingEnquiries} pending customer requests.</p>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
