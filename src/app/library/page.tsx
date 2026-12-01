"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Download,
  Eye,
  ShoppingBag,
  Bookmark,
  Lock,
  LayoutGrid,
  List,
  Search,
  Receipt,
  FileMusic,
  KeyRound,
  CreditCard,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, readApiError } from "@/lib/api-client";
import { openMidtransSnap } from "@/lib/midtrans-snap";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/scores";
import { Navbar } from "@/components/Navbar";
import { ScoreSheetPlate } from "@/components/ScoreSheetPlate";
import { ChangePasswordCard } from "@/components/ChangePasswordCard";
import { FloatingAiButton } from "@/components/FloatingAiButton";
import { StorefrontDrawers } from "@/components/StorefrontDrawers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type LibrarySection = "owned" | "saved" | "orders" | "security";

function LibraryContent() {
  const searchParams = useSearchParams();
  const initialSection: LibrarySection =
    searchParams.get("tab") === "saved"
      ? "saved"
      : searchParams.get("section") === "orders"
        ? "orders"
        : "owned";

  const {
    user,
    scores,
    ownedScoreIds,
    savedScoreIds,
    toggleSaveScore,
    orders,
    refreshLibrary,
    addToCart,
    setIsCartOpen,
  } = useStore();

  const [section, setSection] = useState<LibrarySection>(initialSection);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [query, setQuery] = useState("");
  const [instrumentFilter, setInstrumentFilter] = useState("All");
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);

  const handleSyncOrder = async (orderId: string, silentIfPending = false) => {
    setSyncingOrderId(orderId);
    try {
      const res = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/sync`, {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Unable to check payment status."));
      }
      const data = (await res.json()) as { status: string };
      await refreshLibrary();
      if (data.status === "Settled") {
        toast.success("Payment confirmed! Your PDF is now unlocked in My Scores.");
      } else if (data.status === "Expired") {
        toast.error("This order has expired.");
      } else if (!silentIfPending) {
        toast.info("Payment is still pending.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to check payment status.");
    } finally {
      setSyncingOrderId(null);
    }
  };

  const ownedScores = useMemo(() => {
    const ownedIdSet = new Set(ownedScoreIds);
    return scores.filter(
      (s) =>
        ownedIdSet.has(s.id) &&
        (instrumentFilter === "All" || s.instrument === instrumentFilter) &&
        `${s.title} ${s.composer}`.toLowerCase().includes(query.trim().toLowerCase())
    );
  }, [scores, ownedScoreIds, instrumentFilter, query]);

  const savedScores = useMemo(() => {
    const savedIdSet = new Set(savedScoreIds);
    return scores.filter(
      (s) =>
        savedIdSet.has(s.id) &&
        (instrumentFilter === "All" || s.instrument === instrumentFilter) &&
        `${s.title} ${s.composer}`.toLowerCase().includes(query.trim().toLowerCase())
    );
  }, [scores, savedScoreIds, instrumentFilter, query]);

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <Card>
          <CardContent className="space-y-4 p-10">
            <Lock className="mx-auto h-10 w-10 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Sign in to open My Library
            </h1>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              Your purchased PDFs, saved scores, setlists, and order receipts live inside your
              Solstave account.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button asChild size="lg">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/register">Create Account</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const navItems: { id: LibrarySection; label: string; count: number; icon: React.ReactNode }[] = [
    { id: "owned", label: "My Scores", count: ownedScoreIds.length, icon: <FileMusic className="h-4 w-4" /> },
    { id: "saved", label: "Saved & Bookmarks", count: savedScoreIds.length, icon: <Bookmark className="h-4 w-4" /> },
    { id: "orders", label: "Order History", count: orders.length, icon: <Receipt className="h-4 w-4" /> },
    { id: "security", label: "Account Security", count: 0, icon: <KeyRound className="h-4 w-4" /> },
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left MuseScore-Style Workspace Sidebar */}
        <aside className="lg:col-span-3">
          <div className="space-y-5 rounded-2xl bg-card p-5">
            <div className="flex items-center gap-3">
              <Avatar className="h-11 w-11">
                <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>

            <Separator />

            <nav className="flex flex-wrap gap-1.5 lg:flex-col">
              {navItems.map((item) => (
                <Button
                  key={item.id}
                  variant={section === item.id ? "secondary" : "ghost"}
                  onClick={() => setSection(item.id)}
                  className={`shrink-0 justify-between ${
                    section === item.id ? "font-semibold text-primary" : "text-muted-foreground"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  <Badge variant="outline" className="ml-2 text-[11px] tabular-nums">
                    {item.count}
                  </Badge>
                </Button>
              ))}
            </nav>

            <Separator />

            <Button asChild variant="outline" className="w-full">
              <Link href="/#catalogue">Browse Catalog</Link>
            </Button>
          </div>
        </aside>

        {/* Right Main Content */}
        <div className="space-y-6 lg:col-span-9">
          {/* Header & Toolbar */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {navItems.find((n) => n.id === section)?.label}
              </h1>
              <p className="text-xs text-muted-foreground">
                Open any score in the interactive viewer, adjust tempo, or download printable PDFs.
              </p>
            </div>

            {(section === "owned" || section === "saved") && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant={viewMode === "grid" ? "secondary" : "ghost"}
                  size="icon"
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid view"
                  className="h-8 w-8"
                >
                  <LayoutGrid className="h-4 w-4" />
                </Button>
                <Button
                  variant={viewMode === "list" ? "secondary" : "ghost"}
                  size="icon"
                  onClick={() => setViewMode("list")}
                  aria-label="List view"
                  className="h-8 w-8"
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {/* Search & Instrument Filter */}
          {(section === "owned" || section === "saved") && (
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter your library by title or composer..."
                  className="bg-card pl-9"
                />
              </div>
              <Select value={instrumentFilter} onValueChange={setInstrumentFilter}>
                <SelectTrigger className="w-full bg-card sm:w-48">
                  <SelectValue placeholder="Instrument" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Instruments</SelectItem>
                  <SelectItem value="Solo Piano">Solo Piano</SelectItem>
                  <SelectItem value="Violin & Piano">Violin & Piano</SelectItem>
                  <SelectItem value="Jazz Piano">Jazz Piano</SelectItem>
                  <SelectItem value="Classical Guitar">Classical Guitar</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {/* MY SCORES */}
          {section === "owned" && (
            <>
              {ownedScores.length === 0 ? (
                <Card>
                  <CardContent className="p-10 text-center">
                    <p className="text-base font-medium text-foreground">No matching scores</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Try clearing your search or browse the catalog for new editions.
                    </p>
                  </CardContent>
                </Card>
              ) : viewMode === "grid" ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {ownedScores.map((score) => {
                    return (
                      <Card key={score.id} className="overflow-hidden">
                        <div className="bg-muted p-4">
                          <Link href={`/scores/${score.id}`} className="block">
                            <ScoreSheetPlate score={score} pageNumber={1} compact />
                          </Link>
                        </div>
                        <CardContent className="space-y-3 p-4">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-xs text-muted-foreground">
                                {score.composer}, {score.pages} pp
                              </p>
                              <Badge variant="secondary" className="shrink-0 text-[10px]">
                                Owned
                              </Badge>
                            </div>
                            <Link
                              href={`/scores/${score.id}`}
                              className="mt-0.5 block truncate text-sm font-semibold text-foreground hover:text-primary"
                            >
                              {score.title}
                            </Link>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button size="sm" asChild className="flex-1 text-xs">
                              <Link href={`/scores/${score.id}`}>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Open Viewer</span>
                              </Link>
                            </Button>
                            <Button
                              size="icon"
                              variant="outline"
                              asChild
                              aria-label={`Download ${score.title} PDF`}
                              className="h-8 w-8"
                            >
                              <a href={`/api/scores/${encodeURIComponent(score.id)}/download`}>
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Card className="overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Edition</TableHead>
                        <TableHead>Instrument</TableHead>
                        <TableHead>Key</TableHead>
                        <TableHead>Pages</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ownedScores.map((score) => (
                        <TableRow key={score.id}>
                          <TableCell>
                            <Link
                              href={`/scores/${score.id}`}
                              className="text-xs font-semibold text-foreground hover:text-primary"
                            >
                              {score.title}
                            </Link>
                            <p className="text-[11px] text-muted-foreground">{score.composer}</p>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {score.instrument}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {score.keySignature}
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">{score.pages}</TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button variant="outline" size="sm" asChild className="h-7 text-xs">
                                <Link href={`/scores/${score.id}`}>Open</Link>
                              </Button>
                              <Button size="sm" asChild className="h-7 text-xs">
                                <a href={`/api/scores/${encodeURIComponent(score.id)}/download`}>
                                  <Download className="h-3 w-3" />
                                  <span>PDF</span>
                                </a>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              )}
            </>
          )}

          {/* SAVED & BOOKMARKS */}
          {section === "saved" && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {savedScores.map((score) => (
                <Card key={score.id} className="overflow-hidden">
                  <div className="bg-muted p-4">
                    <Link href={`/scores/${score.id}`} className="block">
                      <ScoreSheetPlate score={score} pageNumber={1} compact />
                    </Link>
                  </div>
                  <CardContent className="space-y-3 p-4">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {score.composer}, {score.difficulty}
                      </p>
                      <Link
                        href={`/scores/${score.id}`}
                        className="mt-0.5 block truncate text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {score.title}
                      </Link>
                      <p className="mt-1 text-xs font-semibold text-primary tabular-nums">
                        {formatIdr(score.priceIdr)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        className="flex-1 text-xs"
                        onClick={() => {
                          addToCart(score);
                          setIsCartOpen(true);
                        }}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Add to Cart</span>
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        onClick={() => toggleSaveScore(score.id)}
                        aria-label={`Remove bookmark for ${score.title}`}
                        className="h-8 w-8"
                      >
                        <Bookmark className="h-3.5 w-3.5 fill-primary text-primary" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* ORDER HISTORY */}
          {section === "orders" && (
            <Card className="overflow-hidden">
              <div className="divide-y divide-border md:hidden">
                {orders.map((o) => (
                  <div key={o.id} className="space-y-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-primary tabular-nums">{o.id}</span>
                      <Badge variant="secondary" className="text-[11px]">
                        {o.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground">
                      {o.items.map((i) => i.title).join(", ")}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="tabular-nums">{o.date} · {o.paymentMethod}</span>
                      <span className="text-xs font-semibold text-foreground tabular-nums">
                        {formatIdr(o.totalIdr)}
                      </span>
                    </div>
                    {o.status === "Pending" && (o.snapToken || o.redirectUrl) && (
                      <div className="flex flex-col gap-2">
                        <Button
                          size="sm"
                          className="w-full text-xs"
                          onClick={() =>
                            openMidtransSnap({
                              snapToken: o.snapToken,
                              redirectUrl: o.redirectUrl,
                              onSuccess: async () => {
                                await handleSyncOrder(o.id, true);
                              },
                              onPending: () =>
                                toast.info("Payment is still pending. You can resume anytime."),
                              onError: (msg) => toast.error(msg),
                              onClose: async () => {
                                await handleSyncOrder(o.id, true);
                              },
                            })
                          }
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>Continue Payment</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={syncingOrderId === o.id}
                          onClick={() => void handleSyncOrder(o.id)}
                          className="w-full text-xs"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${syncingOrderId === o.id ? "animate-spin" : ""}`} />
                          <span>{syncingOrderId === o.id ? "Checking..." : "Check Status"}</span>
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Editions</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="text-xs font-semibold text-primary tabular-nums">
                        {o.id}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {o.date}
                      </TableCell>
                      <TableCell className="text-xs">
                        {o.items.map((i) => i.title).join(", ")}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{o.paymentMethod}</TableCell>
                      <TableCell className="text-xs font-semibold tabular-nums">
                        {formatIdr(o.totalIdr)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[11px]">
                          {o.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {o.status === "Pending" && (o.snapToken || o.redirectUrl) ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() =>
                                openMidtransSnap({
                                  snapToken: o.snapToken,
                                  redirectUrl: o.redirectUrl,
                                  onSuccess: async () => {
                                    await handleSyncOrder(o.id, true);
                                  },
                                  onPending: () =>
                                    toast.info("Payment is still pending. You can resume anytime."),
                                  onError: () =>
                                    toast.error("Payment could not be completed. Please try again."),
                                  onClose: async () => {
                                    await handleSyncOrder(o.id, true);
                                  },
                                })
                              }
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              <span>Continue Payment</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={syncingOrderId === o.id}
                              onClick={() => void handleSyncOrder(o.id)}
                              className="h-7 px-2 text-xs"
                              aria-label={`Check status for ${o.id}`}
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${syncingOrderId === o.id ? "animate-spin" : ""}`} />
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                </Table>
              </div>
            </Card>
          )}

          {section === "security" && (
            <div className="max-w-xl">
              <ChangePasswordCard />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export default function LibraryPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <LibraryContent />
      </Suspense>
      <FloatingAiButton />
      <StorefrontDrawers />
    </div>
  );
}
