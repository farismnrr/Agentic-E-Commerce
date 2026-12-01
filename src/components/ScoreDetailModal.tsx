"use client";

import React, { useState } from "react";
import { Play, Pause, Lock, ShoppingBag, ChevronLeft, ChevronRight } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { LICENSE_MULTIPLIERS, type LicenseTier, formatIdr } from "@/data/mock-scores";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

export function ScoreDetailModal() {
  const {
    selectedScore,
    setSelectedScore,
    scores,
    addToCart,
    setIsCartOpen,
    playingScore,
    isPlaying,
    togglePlayScore,
  } = useStore();

  const [license, setLicense] = useState<LicenseTier>("personal");
  const [previewPage, setPreviewPage] = useState(1);

  if (!selectedScore) return null;

  const isCurrentPlaying = playingScore?.id === selectedScore.id && isPlaying;
  const finalPrice = Math.round(
    selectedScore.priceIdr * LICENSE_MULTIPLIERS[license].multiplier
  );
  const relatedIdSet = new Set(selectedScore.relatedIds);
  const related = scores.filter((s) => relatedIdSet.has(s.id));

  return (
    <Dialog open={!!selectedScore} onOpenChange={(open) => !open && setSelectedScore(null)}>
      <DialogContent className="max-w-5xl gap-0 overflow-hidden p-0 lg:grid lg:grid-cols-12">
        {/* Left: Engraved Score Preview Plate */}
        <div className="flex flex-col justify-between bg-muted p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-primary tabular-nums">
                {selectedScore.catalogNo}, Page {previewPage} of 3
              </p>
              <p className="text-xs text-muted-foreground">
                Watermarked sample ({selectedScore.pages} pages total)
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                disabled={previewPage <= 1}
                onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                aria-label="Previous preview page"
                className="h-8 w-8 bg-card"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                disabled={previewPage >= 3}
                onClick={() => setPreviewPage((p) => Math.min(3, p + 1))}
                aria-label="Next preview page"
                className="h-8 w-8 bg-card"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="relative my-4 overflow-hidden rounded-xl bg-card p-6">
            <div className="mb-4 text-center">
              <p className="text-base font-semibold text-foreground">
                {selectedScore.title}
              </p>
              <p className="text-xs text-muted-foreground">
                {selectedScore.composer}, {selectedScore.keySignature}
              </p>
            </div>

            <svg
              viewBox="0 0 420 220"
              className="w-full text-foreground"
              aria-label="Engraved musical staff preview"
            >
              {[0, 1, 2].map((sys) => {
                const y0 = 20 + sys * 68;
                return (
                  <g key={sys}>
                    {[0, 1, 2, 3, 4].map((line) => (
                      <line
                        key={line}
                        x1="16"
                        y1={y0 + line * 7}
                        x2="404"
                        y2={y0 + line * 7}
                        stroke="#CBD5E1"
                        strokeWidth="1"
                      />
                    ))}
                    <line x1="16" y1={y0} x2="16" y2={y0 + 28} stroke="#111827" strokeWidth="1.5" />
                    <line x1="210" y1={y0} x2="210" y2={y0 + 28} stroke="#94A3B8" strokeWidth="1" />
                    <line x1="404" y1={y0} x2="404" y2={y0 + 28} stroke="#111827" strokeWidth="1.5" />
                    {[48, 84, 122, 160, 238, 276, 314, 356].map((x, idx) => {
                      const ny = y0 + ((idx + previewPage + sys) % 4) * 7 + 3;
                      return (
                        <g key={x}>
                          <ellipse cx={x} cy={ny} rx="4.5" ry="3.2" fill="#111827" />
                          <line
                            x1={x + 4}
                            y1={ny}
                            x2={x + 4}
                            y2={ny - 20}
                            stroke="#111827"
                            strokeWidth="1.2"
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="-rotate-12 rounded-md bg-background/80 px-3 py-1 text-xs font-semibold tracking-widest text-primary/60">
                SOLSTAVE PREVIEW {selectedScore.catalogNo}
              </span>
            </div>
          </div>

          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5 text-primary" />
            <span>Full printable PDF available immediately after payment</span>
          </p>
        </div>

        {/* Right: Details, Licensing & Recommendations */}
        <div className="flex max-h-[85vh] flex-col overflow-y-auto p-6 lg:col-span-6">
          <DialogHeader className="text-left">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{selectedScore.era}</Badge>
              <Badge variant="secondary">{selectedScore.instrument}</Badge>
              <Badge variant="secondary">{selectedScore.grade}</Badge>
            </div>
            <DialogTitle className="mt-2 text-2xl font-semibold text-foreground">
              {selectedScore.title}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {selectedScore.composer}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => togglePlayScore(selectedScore)}
              className="rounded-full"
            >
              {isCurrentPlaying ? (
                <Pause className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Play className="h-3.5 w-3.5 text-primary" />
              )}
              <span>{isCurrentPlaying ? "Pause Preview" : "Play Harmonic Preview"}</span>
            </Button>
            <span className="text-xs text-muted-foreground tabular-nums">
              {selectedScore.tempoBpm} BPM, {selectedScore.duration}
            </span>
          </div>

          <Tabs defaultValue="notes" className="mt-5">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="notes">Edition Notes</TabsTrigger>
              <TabsTrigger value="licensing">Licensing Tiers</TabsTrigger>
            </TabsList>

            <TabsContent value="notes" className="mt-3 space-y-3">
              <p className="text-sm leading-relaxed text-muted-foreground">
                {selectedScore.description}
              </p>
              <div className="rounded-xl bg-muted p-3.5 text-xs leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Editorial commentary:</strong>{" "}
                {selectedScore.editionNotes}
              </div>
            </TabsContent>

            <TabsContent value="licensing" className="mt-3 space-y-2">
              {(Object.keys(LICENSE_MULTIPLIERS) as LicenseTier[]).map((tier) => {
                const info = LICENSE_MULTIPLIERS[tier];
                const tierPrice = Math.round(selectedScore.priceIdr * info.multiplier);
                const active = license === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setLicense(tier)}
                    className={`flex w-full items-center justify-between rounded-xl p-3 text-left transition-colors cursor-pointer ${
                      active ? "bg-secondary ring-1 ring-primary" : "bg-muted hover:bg-secondary/70"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-foreground">{info.label}</p>
                      <p className="text-[11px] text-muted-foreground">{info.subtitle}</p>
                    </div>
                    <span className="text-xs font-semibold text-foreground tabular-nums">
                      {formatIdr(tierPrice)}
                    </span>
                  </button>
                );
              })}
            </TabsContent>
          </Tabs>

          <Button
            size="lg"
            onClick={() => {
              addToCart(selectedScore, license);
              setSelectedScore(null);
              setIsCartOpen(true);
            }}
            className="mt-5 w-full rounded-xl"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="tabular-nums">Add to Cart ({formatIdr(finalPrice)})</span>
          </Button>

          {related.length > 0 && (
            <>
              <Separator className="my-5" />
              <div>
                <p className="text-xs font-semibold text-foreground">Similar Scores</p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {related.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => {
                        setSelectedScore(rel);
                        setPreviewPage(1);
                      }}
                      className="rounded-xl bg-muted p-3 text-left transition-colors hover:bg-secondary cursor-pointer"
                    >
                      <p className="truncate text-sm font-medium text-foreground">
                        {rel.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {rel.composer}, {rel.difficulty}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
