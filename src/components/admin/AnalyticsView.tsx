"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { TrendingUp, AlertCircle } from "lucide-react";
import { apiFetch, readApiError } from "@/lib/api-client";
import { formatIdr } from "@/data/scores";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { MonthlyRevenuePoint } from "@/components/admin/RevenueVelocityChart";

const RevenueVelocityChart = dynamic(
  () => import("@/components/admin/RevenueVelocityChart").then((m) => m.RevenueVelocityChart),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[290px] w-full rounded-xl" />,
  }
);

interface AnalyticsPayload {
  grossRevenue: number;
  settledOrders: number;
  pendingOrders: number;
  totalEntitlements: number;
  avgOrderValue: number;
  monthlyRevenue: MonthlyRevenuePoint[];
  topScores: Array<{
    id: string;
    title: string;
    composer: string;
    priceIdr: number;
    isFree: boolean;
    soldCount: number;
  }>;
}

export function AnalyticsView() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await apiFetch("/api/admin/analytics", { cache: "no-store" });
        if (!res.ok) {
          throw new Error(await readApiError(res, "Failed to load analytics"));
        }
        const json = (await res.json()) as AnalyticsPayload;
        if (!cancelled) setData(json);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to load analytics");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
        <Skeleton className="h-[340px] w-full rounded-xl" />
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg ?? "Analytics unavailable."}</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Gross Revenue</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatIdr(data.grossRevenue)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="inline-flex items-center gap-1 text-xs text-primary">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Settled orders total</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Settled Orders</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {data.settledOrders}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground tabular-nums">
              {data.pendingOrders} pending settlement
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Unlocked Scores</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {data.totalEntitlements}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Active customer entitlements</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Average Order Value</CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatIdr(data.avgOrderValue)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Across settled orders</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-base">Monthly Revenue</CardTitle>
            <CardDescription className="text-xs">
              Last 6 months of settled digital score sales
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RevenueVelocityChart data={data.monthlyRevenue} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Top Performing Scores</CardTitle>
            <CardDescription className="text-xs">Ranked by active entitlements</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.topScores.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl bg-muted p-3"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate text-xs font-semibold text-foreground">{s.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {s.composer}, {s.isFree ? "Free" : formatIdr(s.priceIdr)}
                  </p>
                </div>
                <Badge variant="secondary" className="shrink-0 text-[11px] tabular-nums">
                  {s.soldCount} unlocked
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
