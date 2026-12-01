"use client";

import React from "react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

export interface MonthlyRevenuePoint {
  month: string;
  revenue: number;
  orders: number;
}

const chartConfig = {
  revenue: { label: "Revenue (IDR)", color: "var(--chart-1)" },
  orders: { label: "Settled Orders", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function RevenueVelocityChart({ data }: { data: MonthlyRevenuePoint[] }) {
  return (
    <ChartContainer config={chartConfig} className="h-[290px] w-full">
      <AreaChart data={data} margin={{ left: 12, right: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <Area
          dataKey="revenue"
          type="natural"
          fill="var(--color-revenue)"
          fillOpacity={0.2}
          stroke="var(--color-revenue)"
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  );
}
