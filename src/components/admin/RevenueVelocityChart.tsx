"use client";

import React from "react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

const REVENUE_DATA = [
  { month: "Jul", revenue: 3250000, downloads: 58 },
  { month: "Aug", revenue: 4120000, downloads: 74 },
  { month: "Sep", revenue: 3890000, downloads: 69 },
  { month: "Oct", revenue: 5400000, downloads: 96 },
  { month: "Nov", revenue: 6780000, downloads: 121 },
  { month: "Dec", revenue: 7950000, downloads: 142 },
];

const chartConfig = {
  revenue: { label: "Revenue (IDR)", color: "var(--chart-1)" },
  downloads: { label: "PDF Downloads", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function RevenueVelocityChart() {
  return (
    <ChartContainer config={chartConfig} className="h-[290px] w-full">
      <AreaChart data={REVENUE_DATA} margin={{ left: 12, right: 12 }}>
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
