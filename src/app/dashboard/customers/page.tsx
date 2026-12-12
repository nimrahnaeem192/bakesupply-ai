"use client";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface CustomerRow {
  id: string;
  bakeryName: string;
  contactName: string;
  email: string;
  phone: string | null;
  deliveryAddress: string | null;
  _count: { conversations: number; enquiries: number; orders: number };
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/supplier/customers")
      .then((r) => r.json())
      .then((data) => setCustomers(data.customers || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Bakery Customers</h1>
        <p className="text-sm text-[#7A4A3A]">
          Customers registered strictly under your supplier workspace.
        </p>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-[#E9D8C6]" />
      ) : customers.length === 0 ? (
        <Card className="bg-[#F7F2EC]">
          <CardContent className="py-10 text-center text-sm text-[#7A4A3A]">
            No bakery customers registered with your workspace yet.
          </CardContent>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Bakery Name</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Delivery Address</TableHead>
              <TableHead>Activity</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-semibold">{c.bakeryName}</TableCell>
                <TableCell>
                  <div>{c.contactName}</div>
                  <div className="text-xs text-[#7A4A3A]">{c.email}</div>
                </TableCell>
                <TableCell className="text-xs">{c.deliveryAddress || "—"}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline">{c._count.conversations} chats</Badge>
                    <Badge variant="outline">{c._count.enquiries} enquiries</Badge>
                    <Badge variant="secondary">{c._count.orders} orders</Badge>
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
