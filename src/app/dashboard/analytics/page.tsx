"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AnalyticsPayload {
  metrics: {
    totalCustomers: number;
    totalEnquiries: number;
    totalOrders: number;
    pendingEnquiries: number;
    confirmedOrders: number;
    lowStockCount: number;
    totalChatInteractions: number;
  };
  orderTrends: Array<{ date: string; orders: number; estimatedValue: number }>;
  chatIntentBreakdown: Array<{ intent: string; count: number }>;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/supplier/overview")
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-[#E9D8C6]" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Supplier Analytics</h1>
        <p className="text-sm text-[#7A4A3A]">
          Computed exclusively from persisted tenant database records (no fabricated metrics).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="bg-[#F7F2EC]">
          <CardHeader>
            <CardTitle className="text-base">Order Trends</CardTitle>
            <CardDescription>Daily persisted orders for your workspace</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {!data || data.orderTrends.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[#7A4A3A]">
                No persisted orders yet to plot.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.orderTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D9C3AE" />
                  <XAxis dataKey="date" stroke="#4B2E2A" fontSize={12} />
                  <YAxis stroke="#4B2E2A" fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="estimatedValue" fill="#7A4A3A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="bg-[#F7F2EC]">
          <CardHeader>
            <CardTitle className="text-base">Chatbot Request Intent Breakdown</CardTitle>
            <CardDescription>Real customer purchasing query categories</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {!data || data.chatIntentBreakdown.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[#7A4A3A]">
                No chatbot interactions recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.chatIntentBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D9C3AE" />
                  <XAxis dataKey="intent" stroke="#4B2E2A" fontSize={11} />
                  <YAxis stroke="#4B2E2A" fontSize={12} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4B2E2A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
