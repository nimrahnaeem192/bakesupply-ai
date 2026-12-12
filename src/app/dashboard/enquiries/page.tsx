"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";

interface EnquiryRow {
  id: string;
  enquiryNumber: string;
  status: string;
  estimatedTotal: string;
  currency: string;
  deliveryRequirements: string | null;
  items: Array<{ productName: string; quantityPacks: number; publishedPrice: number }>;
  createdAt: string;
  customer: { bakeryName: string; contactName: string; email: string };
}

export default function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState<EnquiryRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadEnquiries() {
    setLoading(true);
    const res = await fetch("/api/supplier/enquiries");
    const data = await res.json();
    if (res.ok) setEnquiries(data.enquiries || []);
    setLoading(false);
  }

  useEffect(() => {
    loadEnquiries();
  }, []);

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/supplier/enquiries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await loadEnquiries();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Customer Enquiries</h1>
        <p className="text-sm text-[#7A4A3A]">
          Review incoming bakery procurement enquiries, line items, and estimated totals.
        </p>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-[#E9D8C6]" />
      ) : enquiries.length === 0 ? (
        <Card className="bg-[#F7F2EC]">
          <CardContent className="py-10 text-center text-sm text-[#7A4A3A]">
            No enquiries submitted yet.
          </CardContent>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Enquiry #</TableHead>
              <TableHead>Bakery Customer</TableHead>
              <TableHead>Items</TableHead>
              <TableHead>Estimated Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {enquiries.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="font-mono text-xs font-semibold">{e.enquiryNumber}</TableCell>
                <TableCell>
                  <div className="font-medium">{e.customer.bakeryName}</div>
                  <div className="text-xs text-[#7A4A3A]">{e.customer.email}</div>
                </TableCell>
                <TableCell className="text-xs">
                  {(e.items || []).map((it, i) => (
                    <div key={i}>
                      {it.quantityPacks}&times; {it.productName}
                    </div>
                  ))}
                </TableCell>
                <TableCell>{formatCurrency(e.estimatedTotal, e.currency)}</TableCell>
                <TableCell>
                  <Badge variant={e.status === "ACCEPTED" ? "success" : "warning"}>
                    {e.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => updateStatus(e.id, "QUOTED")}>
                      Mark Quoted
                    </Button>
                    <Button size="sm" onClick={() => updateStatus(e.id, "ACCEPTED")}>
                      Accept
                    </Button>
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
