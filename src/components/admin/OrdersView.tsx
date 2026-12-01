"use client";

import React, { useMemo, useState } from "react";
import { Search, CheckCircle2, RotateCcw, Ban, Send } from "lucide-react";
import { toast } from "sonner";
import { useStore, type OrderRecord, type OrderStatus } from "@/context/StoreContext";
import { formatIdr } from "@/data/scores";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function OrdersView() {
  const { orders, updateOrderStatus } = useStore();
  const [statusFilter, setStatusFilter] = useState<"All" | OrderStatus>("All");
  const [query, setQuery] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [acting, setActing] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleOrderAction = async (
    orderId: string,
    action: "settle" | "refund" | "expire" | "resend_email",
    successMsg: string
  ) => {
    setActing(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await updateOrderStatus(orderId, action);
      setActionMessage(successMsg);
      toast.success(successMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Order action failed";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setActing(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "All" && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.id} ${o.customerName} ${o.customerEmail} ${o.midtransTxId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, query]);

  const liveSelected = selectedOrder
    ? orders.find((o) => o.id === selectedOrder.id) ?? selectedOrder
    : null;

  const badgeVariant = (status: OrderStatus) => {
    if (status === "Settled") return "default";
    if (status === "Pending") return "secondary";
    return "outline";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as "All" | OrderStatus)}
        >
          <TabsList>
            <TabsTrigger value="All">All ({orders.length})</TabsTrigger>
            <TabsTrigger value="Settled">Settled</TabsTrigger>
            <TabsTrigger value="Pending">Pending</TabsTrigger>
            <TabsTrigger value="Refunded">Refunded</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order ID, email, Tx ID..."
            className="bg-card pl-9 text-xs"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="divide-y divide-border md:hidden">
          {filtered.map((order) => (
            <button
              key={order.id}
              type="button"
              onClick={() => setSelectedOrder(order)}
              className="w-full space-y-2 p-4 text-left transition-colors hover:bg-muted/50 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary tabular-nums">{order.id}</span>
                <Badge variant={badgeVariant(order.status)} className="text-[11px]">
                  {order.status}
                </Badge>
              </div>
              <div>
                <p className="text-xs font-medium text-foreground">{order.customerName}</p>
                <p className="truncate text-[11px] text-muted-foreground">{order.customerEmail}</p>
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="tabular-nums">{order.date} · {order.paymentMethod}</span>
                <span className="text-xs font-semibold text-foreground tabular-nums">
                  {formatIdr(order.totalIdr)}
                </span>
              </div>
            </button>
          ))}
        </div>
        <div className="hidden md:block">
          <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((order) => (
              <TableRow
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="cursor-pointer"
              >
                <TableCell className="text-xs font-semibold text-primary tabular-nums">
                  {order.id}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground tabular-nums">
                  {order.date}
                </TableCell>
                <TableCell>
                  <p className="text-xs font-medium text-foreground">{order.customerName}</p>
                  <p className="text-[11px] text-muted-foreground">{order.customerEmail}</p>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{order.paymentMethod}</TableCell>
                <TableCell className="text-xs font-semibold tabular-nums">
                  {formatIdr(order.totalIdr)}
                </TableCell>
                <TableCell>
                  <Badge variant={badgeVariant(order.status)} className="text-[11px]">
                    {order.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" className="h-7 text-xs">
                    Inspect
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
      </Card>

      {/* Order Detail Inspection Sheet */}
      <Sheet open={!!liveSelected} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          {liveSelected && (
            <>
              <SheetHeader className="px-6 py-5 text-left">
                <div className="flex items-center justify-between pr-6">
                  <SheetTitle className="text-lg font-semibold tabular-nums">
                    {liveSelected.id}
                  </SheetTitle>
                  <Badge variant={badgeVariant(liveSelected.status)}>{liveSelected.status}</Badge>
                </div>
                <SheetDescription className="text-xs">
                  Transaction: {liveSelected.midtransTxId} ({liveSelected.paymentMethod})
                </SheetDescription>
              </SheetHeader>

              <Separator />

              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                <div className="rounded-xl bg-muted p-4 text-xs">
                  <p className="font-semibold text-foreground">{liveSelected.customerName}</p>
                  <p className="text-muted-foreground">{liveSelected.customerEmail}</p>
                  <p className="mt-1 text-muted-foreground">Order Date: {liveSelected.date}</p>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-foreground">Line Items</p>
                  {liveSelected.items.map((item) => (
                    <div
                      key={`${item.catalogNo}-${item.license}`}
                      className="flex items-center justify-between rounded-xl bg-muted p-3 text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate font-semibold text-foreground">{item.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.catalogNo} · Digital PDF
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {formatIdr(item.priceIdr)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-border pt-3 text-sm font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatIdr(liveSelected.totalIdr)}</span>
                </div>

                <Separator />

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">Order Actions</p>
                  {actionMessage && (
                    <p className="rounded-md bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                      {actionMessage}
                    </p>
                  )}
                  {actionError && (
                    <p className="rounded-md bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
                      {actionError}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-2">
                    {liveSelected.status !== "Settled" && (
                      <Button
                        size="sm"
                        disabled={acting}
                        onClick={() =>
                          handleOrderAction(
                            liveSelected.id,
                            "settle",
                            "Order marked as settled and PDF entitlement granted."
                          )
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Mark as Paid & Deliver PDF</span>
                      </Button>
                    )}
                    {liveSelected.status === "Settled" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={acting}
                        onClick={() =>
                          handleOrderAction(
                            liveSelected.id,
                            "resend_email",
                            `Download link re-sent to ${liveSelected.customerEmail}`
                          )
                        }
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Resend Download Email</span>
                      </Button>
                    )}
                    {liveSelected.status !== "Refunded" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={acting}
                        onClick={() =>
                          handleOrderAction(
                            liveSelected.id,
                            "refund",
                            "Order refunded and PDF access revoked."
                          )
                        }
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Issue Refund & Revoke Access</span>
                      </Button>
                    )}
                    {liveSelected.status === "Pending" && (
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={acting}
                        onClick={() =>
                          handleOrderAction(
                            liveSelected.id,
                            "expire",
                            "Pending order marked as expired."
                          )
                        }
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Expire Pending Order</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
