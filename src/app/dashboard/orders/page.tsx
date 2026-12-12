"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";

interface OrderRow {
  id: string;
  orderNumber: string;
  status: string;
  currency: string;
  estimatedTotal: string;
  confirmedTotal: string | null;
  createdAt: string;
  customer: { bakeryName: string; email: string };
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadOrders() {
    setLoading(true);
    const res = await fetch("/api/supplier/orders");
    const data = await res.json();
    if (res.ok) setOrders(data.orders || []);
    setLoading(false);
  }

  useEffect(() => {
    loadOrders();
  }, []);

  async function updateOrder(id: string, status: string, estimatedTotal: string) {
    const res = await fetch(`/api/supplier/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        ...(status === "CONFIRMED" ? { confirmedTotal: Number(estimatedTotal) } : {}),
      }),
    });
    if (res.ok) await loadOrders();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Orders</h1>
        <p className="text-sm text-[#7A4A3A]">
          Truthful supplier-confirmed order workflow for your bakery customers.
        </p>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-[#E9D8C6]" />
      ) : orders.length === 0 ? (
        <Card className="bg-[#F7F2EC]">
          <CardContent className="py-10 text-center text-sm text-[#7A4A3A]">
            No orders created yet.
          </CardContent>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order #</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Estimated / Confirmed</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Supplier Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((o) => (
              <TableRow key={o.id}>
                <TableCell className="font-mono text-xs font-semibold">{o.orderNumber}</TableCell>
                <TableCell>
                  <div className="font-medium">{o.customer.bakeryName}</div>
                  <div className="text-xs text-[#7A4A3A]">{o.customer.email}</div>
                </TableCell>
                <TableCell>
                  <div>Est: {formatCurrency(o.estimatedTotal, o.currency)}</div>
                  {o.confirmedTotal && (
                    <div className="text-xs text-[#3B522D]">
                      Confirmed: {formatCurrency(o.confirmedTotal, o.currency)}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={o.status === "CONFIRMED" || o.status === "DELIVERED" ? "success" : "warning"}>
                    {o.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex gap-1.5">
                    {o.status === "PENDING_SUPPLIER_CONFIRMATION" && (
                      <Button size="sm" onClick={() => updateOrder(o.id, "CONFIRMED", o.estimatedTotal)}>
                        Confirm Order
                      </Button>
                    )}
                    {o.status === "CONFIRMED" && (
                      <Button size="sm" variant="secondary" onClick={() => updateOrder(o.id, "DISPATCHED", o.estimatedTotal)}>
                        Mark Dispatched
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
