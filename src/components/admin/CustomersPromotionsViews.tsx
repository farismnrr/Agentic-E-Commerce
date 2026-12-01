"use client";

import React, { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/scores";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function CustomersView() {
  const { orders } = useStore();

  const customers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; email: string; orderCount: number; totalSpent: number; lastDate: string }
    >();
    orders.forEach((o) => {
      const prev = map.get(o.customerEmail);
      const spent = o.status === "Settled" ? o.totalIdr : 0;
      if (!prev) {
        map.set(o.customerEmail, {
          name: o.customerName,
          email: o.customerEmail,
          orderCount: 1,
          totalSpent: spent,
          lastDate: o.date,
        });
      } else {
        prev.orderCount += 1;
        prev.totalSpent += spent;
        if (o.date > prev.lastDate) prev.lastDate = o.date;
      }
    });
    return Array.from(map.values());
  }, [orders]);

  return (
    <Card className="overflow-hidden">
      <div className="divide-y divide-border md:hidden">
        {customers.map((c) => (
          <div key={c.email} className="space-y-1.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-semibold text-foreground">{c.name}</p>
              <span className="shrink-0 text-xs font-semibold text-foreground tabular-nums">
                {formatIdr(c.totalSpent)}
              </span>
            </div>
            <p className="truncate text-[11px] text-muted-foreground">{c.email}</p>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
              <span>{c.orderCount} orders</span>
              <span>Last: {c.lastDate}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="hidden md:block">
        <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer</TableHead>
            <TableHead>Orders</TableHead>
            <TableHead>Total Spent</TableHead>
            <TableHead>Last Activity</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {customers.map((c) => (
            <TableRow key={c.email}>
              <TableCell>
                <p className="text-xs font-semibold text-foreground">{c.name}</p>
                <p className="text-[11px] text-muted-foreground">{c.email}</p>
              </TableCell>
              <TableCell className="text-xs tabular-nums">{c.orderCount}</TableCell>
              <TableCell className="text-xs font-semibold tabular-nums">
                {formatIdr(c.totalSpent)}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground tabular-nums">
                {c.lastDate}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      </div>
    </Card>
  );
}

export function PromotionsView() {
  const { coupons, createCoupon, toggleCoupon, deleteCoupon } = useStore();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState("15");
  const [desc, setDesc] = useState("");

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    createCoupon({
      code: code.trim().toUpperCase(),
      discountPercent: Math.min(90, Math.max(5, parseInt(percent, 10) || 15)),
      description: desc.trim() || "Promotional store discount",
    });
    setCode("");
    setDesc("");
    setOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Manage discount codes customers can use at checkout.
        </p>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          <span>Create Coupon</span>
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="divide-y divide-border md:hidden">
          {coupons.map((c) => (
            <div key={c.id} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-primary">{c.code}</p>
                  <p className="text-[11px] text-muted-foreground">{c.description}</p>
                </div>
                <Badge variant="secondary" className="shrink-0 text-[11px] tabular-nums">
                  {c.discountPercent}% off
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {c.usageCount} uses
                </span>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={c.active}
                    onCheckedChange={() => void toggleCoupon(c.id, !c.active)}
                    aria-label={`Toggle coupon ${c.code}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteCoupon(c.id)}
                    className="h-8 w-8 text-destructive"
                    aria-label={`Delete ${c.code}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="hidden md:block">
          <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Discount</TableHead>
              <TableHead>Usage</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="text-right">Remove</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {coupons.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <p className="text-xs font-semibold text-primary">{c.code}</p>
                  <p className="text-[11px] text-muted-foreground">{c.description}</p>
                </TableCell>
                <TableCell className="text-xs font-semibold tabular-nums">
                  {c.discountPercent}%
                </TableCell>
                <TableCell className="text-xs text-muted-foreground tabular-nums">
                  {c.usageCount} uses
                </TableCell>
                <TableCell>
                  <Switch
                    checked={c.active}
                    onCheckedChange={() => void toggleCoupon(c.id, !c.active)}
                    aria-label={`Toggle coupon ${c.code}`}
                  />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteCoupon(c.id)}
                    className="h-8 w-8 text-destructive"
                    aria-label={`Delete ${c.code}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Promotion Code</DialogTitle>
            <DialogDescription>Add a discount code for Solstave customers.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="promo-code" className="text-xs">
                Code <span className="text-destructive" aria-hidden="true">*</span>
              </Label>
              <Input
                id="promo-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="CHAMBER10"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-pct" className="text-xs">
                Discount (%) <span className="text-destructive" aria-hidden="true">*</span>
              </Label>
              <Input
                id="promo-pct"
                type="number"
                required
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-desc" className="text-xs">
                Description <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id="promo-desc"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="10% off chamber music parts"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
