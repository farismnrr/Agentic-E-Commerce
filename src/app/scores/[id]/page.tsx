"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Play,
  Pause,
  RotateCcw,
  Bookmark,
  ShoppingBag,
  Download,
  ZoomIn,
  ZoomOut,
  ArrowLeft,
  Volume2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { LICENSE_MULTIPLIERS, type LicenseTier, formatIdr } from "@/data/mock-scores";
import { Navbar } from "@/components/Navbar";
import { ScoreSheetPlate } from "@/components/ScoreSheetPlate";
import { FloatingAiButton } from "@/components/FloatingAiButton";
import { AiConciergeDrawer } from "@/components/AiConciergeDrawer";
import { CartCheckoutDrawer } from "@/components/CartCheckoutDrawer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent } from "@/components/ui/card";

export default function ScoreViewerPage() {
  const params = useParams<{ id: string }>();
  const {
    scores,
    ownedScoreIds,
    savedScoreIds,
    toggleSaveScore,
    addToCart,
    setIsCartOpen,
    playingScore,
    isPlaying,
    togglePlayScore,
  } = useStore();

  const score = scores.find((s) => s.id === params.id) ?? scores[0];
  const isOwned = ownedScoreIds.includes(score.id);
  const isSaved = savedScoreIds.includes(score.id);
  const isCurrentPlaying = playingScore?.id === score.id && isPlaying;

  const [license, setLicense] = useState<LicenseTier>("personal");
  const [tempoMultiplier, setTempoMultiplier] = useState<0.75 | 1 | 1.25>(1);
  const [transpose, setTranspose] = useState(0);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [activeBar, setActiveBar] = useState(1);

  useEffect(() => {
    if (!isCurrentPlaying) return;
    const interval = setInterval(() => {
      setActiveBar((prev) => (prev >= 24 ? 1 : prev + 1));
    }, Math.round(900 / tempoMultiplier));
    return () => clearInterval(interval);
  }, [isCurrentPlaying, tempoMultiplier]);

  const finalPrice = Math.round(score.priceIdr * LICENSE_MULTIPLIERS[license].multiplier);
  const relatedIdSet = new Set(score.relatedIds);
  const related = scores.filter((s) => relatedIdSet.has(s.id));
  const pagesToShow = isOwned ? [1, 2, 3, 4] : [1, 2, 3];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Sticky MuseScore-Style Viewer Toolbar */}
      <div className="sticky top-16 z-30 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
              <Link href="/#catalogue">
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Catalog</span>
              </Link>
            </Button>
            <Separator orientation="vertical" className="h-5" />
            <Button
              size="sm"
              onClick={() => togglePlayScore(score)}
              className="rounded-full"
            >
              {isCurrentPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-0.5" />
              )}
              <span>{isCurrentPlaying ? "Pause" : "Play"}</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setActiveBar(1)}
              aria-label="Restart measure"
              className="h-8 w-8"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <div className="hidden md:flex items-center gap-2 pl-2">
              <Slider
                value={[activeBar]}
                max={24}
                min={1}
                step={1}
                onValueChange={(v) => setActiveBar(v[0] ?? 1)}
                className="w-28"
                aria-label="Measure position"
              />
              <span className="text-xs text-muted-foreground tabular-nums">
                Bar {activeBar}/24
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Tempo Speed */}
            <div className="flex items-center rounded-lg bg-muted p-0.5 text-xs">
              {([0.75, 1, 1.25] as const).map((spd) => (
                <Button
                  key={spd}
                  variant={tempoMultiplier === spd ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setTempoMultiplier(spd)}
                  className="h-7 px-2 text-[11px] tabular-nums"
                >
                  {spd}x
                </Button>
              ))}
            </div>

            {/* Transpose */}
            <div className="hidden sm:flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-xs">
              <span className="text-[11px] text-muted-foreground">Transpose</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTranspose((t) => Math.max(-5, t - 1))}
                className="h-5 px-1.5 text-xs"
              >
                -
              </Button>
              <span className="w-6 text-center text-xs font-medium tabular-nums">
                {transpose > 0 ? `+${transpose}` : transpose}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTranspose((t) => Math.min(5, t + 1))}
                className="h-5 px-1.5 text-xs"
              >
                +
              </Button>
            </div>

            {/* Metronome */}
            <Button
              variant={metronomeOn ? "secondary" : "outline"}
              size="sm"
              onClick={() => setMetronomeOn((v) => !v)}
              className="hidden sm:inline-flex h-8 text-xs"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Metronome</span>
            </Button>

            {/* Zoom */}
            <div className="hidden lg:flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setZoom((z) => Math.max(80, z - 10))}
                aria-label="Zoom out"
                className="h-8 w-8"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="w-10 text-center text-xs text-muted-foreground tabular-nums">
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
      </div>

      {/* Main Viewer + Right Sidebar */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 pb-28 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Center Sheet Music Canvas */}
        <div className="space-y-6 lg:col-span-8">
          <div
            className="mx-auto space-y-6 transition-[max-width]"
            style={{ maxWidth: `${Math.round((zoom / 100) * 760)}px` }}
          >
            {pagesToShow.map((pageNum) => (
              <ScoreSheetPlate
                key={pageNum}
                score={score}
                pageNumber={pageNum}
                activeBar={isCurrentPlaying ? activeBar : null}
                locked={!isOwned && pageNum >= 3}
                onUnlockClick={() => {
                  addToCart(score, license);
                  setIsCartOpen(true);
                }}
              />
            ))}
          </div>
        </div>

        {/* Right Sticky Purchase & Info Sidebar */}
        <aside className="lg:col-span-4">
          <div className="sticky top-36 space-y-5">
            <Card>
              <CardContent className="space-y-4 p-6">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="tabular-nums">
                      {score.catalogNo}
                    </Badge>
                    <Badge variant="secondary">{score.instrument}</Badge>
                    <Badge variant="outline">{score.difficulty}</Badge>
                  </div>
                  <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground">
                    {score.title}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {score.composer}, {score.era}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-center">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Key</p>
                    <p className="text-xs font-semibold text-foreground">{score.keySignature}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Tempo</p>
                    <p className="text-xs font-semibold text-foreground tabular-nums">
                      {Math.round(score.tempoBpm * tempoMultiplier)} BPM
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Pages</p>
                    <p className="text-xs font-semibold text-foreground tabular-nums">
                      {score.pages} pp
                    </p>
                  </div>
                </div>

                {isOwned ? (
                  <div className="space-y-2.5">
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={() => alert(`Downloading full PDF: ${score.catalogNo}.pdf`)}
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Full PDF ({score.pages} pages)</span>
                    </Button>
                    <Button variant="outline" asChild className="w-full">
                      <Link href="/library">Open in My Library</Link>
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-foreground">Licensing Tier</p>
                      {(Object.keys(LICENSE_MULTIPLIERS) as LicenseTier[]).map((tier) => {
                        const info = LICENSE_MULTIPLIERS[tier];
                        const tierPrice = Math.round(score.priceIdr * info.multiplier);
                        const active = license === tier;
                        return (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => setLicense(tier)}
                            className={`flex w-full items-center justify-between rounded-xl p-3 text-left transition-colors cursor-pointer ${
                              active
                                ? "bg-secondary ring-1 ring-primary"
                                : "bg-muted hover:bg-secondary/70"
                            }`}
                          >
                            <div className="pr-2">
                              <p className="text-xs font-semibold text-foreground">{info.label}</p>
                              <p className="text-[11px] text-muted-foreground">{info.subtitle}</p>
                            </div>
                            <span className="shrink-0 text-xs font-semibold text-foreground tabular-nums">
                              {formatIdr(tierPrice)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2">
                      <Button
                        size="lg"
                        className="flex-1"
                        onClick={() => {
                          addToCart(score, license);
                          setIsCartOpen(true);
                        }}
                      >
                        <ShoppingBag className="h-4 w-4" />
                        <span className="tabular-nums">Buy ({formatIdr(finalPrice)})</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => toggleSaveScore(score.id)}
                        aria-label="Save score"
                        className="h-11 w-11 shrink-0"
                      >
                        <Bookmark
                          className={`h-4 w-4 ${isSaved ? "fill-primary text-primary" : ""}`}
                        />
                      </Button>
                    </div>
                  </>
                )}

                <Separator />

                <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                  <p>{score.description}</p>
                  <p>
                    <strong className="text-foreground">Editorial commentary:</strong>{" "}
                    {score.editionNotes}
                  </p>
                </div>
              </CardContent>
            </Card>

            {related.length > 0 && (
              <Card>
                <CardContent className="space-y-3 p-5">
                  <p className="text-xs font-semibold text-foreground">Related Editions</p>
                  {related.map((rel) => (
                    <Link
                      key={rel.id}
                      href={`/scores/${rel.id}`}
                      className="flex items-center justify-between rounded-xl bg-muted p-3 transition-colors hover:bg-secondary"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-xs font-semibold text-foreground">{rel.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {rel.composer}, {rel.difficulty}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-primary tabular-nums">
                        {formatIdr(rel.priceIdr)}
                      </span>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </aside>
      </main>

      <FloatingAiButton />
      <AiConciergeDrawer />
      <CartCheckoutDrawer />
    </div>
  );
}
