"use client";

import React from "react";
import dynamic from "next/dynamic";
import { TrendingUp } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/mock-scores";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

const RevenueVelocityChart = dynamic(
  () => import("@/components/admin/RevenueVelocityChart").then((m) => m.RevenueVelocityChart),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[290px] w-full rounded-xl" />,
  }
);

export function AnalyticsView() {
  const { orders, scores } = useStore();
  const settledOrders = orders.filter((o) => o.status === "Settled");
  const grossRevenue = 7950000 + settledOrders.reduce((acc, o) => acc + o.totalIdr, 0);
  const avgOrder =
    settledOrders.length > 0
      ? Math.round(settledOrders.reduce((a, o) => a + o.totalIdr, 0) / settledOrders.length)
      : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Gross Revenue (MTD)</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatIdr(grossRevenue)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="inline-flex items-center gap-1 text-xs text-primary">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>+17.2% vs last month</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Settled Orders</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {140 + settledOrders.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {orders.filter((o) => o.status === "Pending").length} pending settlement
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">PDF Downloads</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">560</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Completed customer downloads</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Average Order Value</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatIdr(avgOrder)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Assistant conversion: 11.4%</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-base">Monthly Revenue</CardTitle>
            <CardDescription className="text-xs">
              6-month digital score sales across all licensing tiers
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RevenueVelocityChart />
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Top Performing Scores</CardTitle>
            <CardDescription className="text-xs">Ranked by settled downloads</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {scores.slice(0, 5).map((s, idx) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl bg-muted p-3"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate text-xs font-semibold text-foreground">{s.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {s.composer}, {formatIdr(s.priceIdr)}
                  </p>
                </div>
                <Badge variant="secondary" className="shrink-0 text-[11px] tabular-nums">
                  {52 - idx * 8} sold
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
