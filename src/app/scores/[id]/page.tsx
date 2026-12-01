"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Bookmark,
  Download,
  ShoppingBag,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/scores";
import { Navbar } from "@/components/Navbar";
import { ScoreSheetPlate } from "@/components/ScoreSheetPlate";
import { FloatingAiButton } from "@/components/FloatingAiButton";
import { StorefrontDrawers } from "@/components/StorefrontDrawers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const FullPdfViewer = dynamic(
  () => import("@/components/FullPdfViewer").then((m) => m.FullPdfViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-border bg-card p-8 text-xs text-muted-foreground">
        Preparing PDF viewer...
      </div>
    ),
  }
);

export default function ScoreViewerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const {
    user,
    scores,
    loadingCatalog,
    ownedScoreIds,
    savedScoreIds,
    toggleSaveScore,
    addToCart,
    setIsCartOpen,
  } = useStore();

  const score = scores.find((s) => s.id === id);
  const [zoom, setZoom] = useState(100);

  if (loadingCatalog && !score) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <main className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-muted-foreground">
          Loading score...
        </main>
      </div>
    );
  }

  if (!score) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <main className="mx-auto max-w-4xl px-4 py-20 text-center">
          <h1 className="text-2xl font-semibold">Score not found</h1>
          <Button asChild className="mt-4">
            <Link href="/">Back to Catalog</Link>
          </Button>
        </main>
      </div>
    );
  }

  const isOwned =
    score.isFree || user?.role === "admin" || ownedScoreIds.includes(score.id);
  const isSaved = savedScoreIds.includes(score.id);
  const finalPrice = score.isFree ? 0 : score.priceIdr;
  const related = scores
    .filter((s) => s.id !== score.id && s.collection === score.collection)
    .slice(0, 3);
  const pagesToShow = score.pages > 1 ? [1, 2] : [1];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <div className="sticky top-16 z-30 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
              <Link href="/#catalogue">
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Catalog</span>
              </Link>
            </Button>
            <Separator orientation="vertical" className="h-5" />
            <span className="truncate text-xs font-medium text-foreground">{score.title}</span>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setZoom((z) => Math.max(80, z - 10))}
              aria-label="Zoom out"
              className="h-8 w-8"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <span className="w-11 text-center text-xs text-muted-foreground tabular-nums">
              {zoom}%
            </span>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setZoom((z) => Math.min(120, z + 10))}
              aria-label="Zoom in"
              className="h-8 w-8"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 pb-24 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-6 lg:col-span-8">
          <div
            className="mx-auto space-y-6 transition-[max-width]"
            style={{ maxWidth: `${Math.round((zoom / 100) * 760)}px` }}
          >
            {isOwned ? (
              <FullPdfViewer scoreId={score.id} title={score.title} />
            ) : (
              pagesToShow.map((pageNum) => (
                <ScoreSheetPlate
                  key={pageNum}
                  score={score}
                  pageNumber={pageNum}
                  locked={pageNum >= 2}
                  priority={pageNum === 1}
                  onUnlockClick={() => {
                    addToCart(score);
                    setIsCartOpen(true);
                  }}
                />
              ))
            )}
          </div>
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-32 space-y-5">
            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-primary tabular-nums">{score.catalogNo}</p>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                      {score.title}
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">{score.composer}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => void toggleSaveScore(score.id)}
                    aria-label="Bookmark score"
                    className="h-9 w-9 shrink-0 rounded-full"
                  >
                    <Bookmark className={`h-4 w-4 ${isSaved ? "fill-primary text-primary" : ""}`} />
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {score.isFree && <Badge>Free</Badge>}
                  <Badge variant="secondary">{score.instrument}</Badge>
                  <Badge variant="secondary">{score.difficulty}</Badge>
                  <Badge variant="outline">{score.keySignature}</Badge>
                  <Badge variant="outline" className="tabular-nums">
                    {score.pages} pages
                  </Badge>
                </div>

                <Separator />

                {isOwned ? (
                  <div className="space-y-3 rounded-xl bg-secondary p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{score.isFree ? "Free PDF Edition" : "In Your Library"}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Full {score.pages}-page printable PDF is ready to download.
                    </p>
                    <Button asChild className="w-full rounded-xl">
                      <a href={`/api/scores/${encodeURIComponent(score.id)}/download`}>
                        <Download className="h-4 w-4" />
                        <span>Download Full PDF ({score.catalogNo}.pdf)</span>
                      </a>
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between rounded-xl bg-muted px-4 py-3.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Digital PDF Edition</p>
                        <p className="text-[11px] text-muted-foreground">
                          One-time purchase · Instant full PDF download
                        </p>
                      </div>
                      <span className="text-base font-semibold text-foreground tabular-nums">
                        {formatIdr(finalPrice)}
                      </span>
                    </div>

                    <Button
                      size="lg"
                      onClick={() => {
                        addToCart(score);
                        setIsCartOpen(true);
                      }}
                      className="w-full rounded-xl"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span className="tabular-nums">Add to Cart · {formatIdr(finalPrice)}</span>
                    </Button>
                  </>
                )}

                <Separator />

                <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                  <p>{score.description}</p>
                  <p className="rounded-lg bg-muted p-3">
                    <strong className="text-foreground">Edition notes:</strong> {score.editionNotes}
                  </p>
                </div>
              </CardContent>
            </Card>

            {related.length > 0 && (
              <Card>
                <CardContent className="space-y-3 p-5">
                  <p className="text-xs font-semibold text-foreground">More in This Collection</p>
                  <div className="space-y-2">
                    {related.map((rel) => (
                      <Link
                        key={rel.id}
                        href={`/scores/${rel.id}`}
                        className="flex items-center justify-between rounded-xl bg-muted p-3 transition-colors hover:bg-secondary"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {rel.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {rel.composer}, {rel.difficulty}
                          </p>
                        </div>
                        <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </aside>
      </main>

      <FloatingAiButton />
      <StorefrontDrawers />
    </div>
  );
}
