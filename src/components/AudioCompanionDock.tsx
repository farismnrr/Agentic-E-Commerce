"use client";

import React from "react";
import { Play, Pause, X, Eye, ShoppingBag, AudioLines } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/mock-scores";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

export function AudioCompanionDock() {
  const {
    playingScore,
    isPlaying,
    playProgress,
    togglePlayScore,
    stopAudio,
    setSelectedScore,
    addToCart,
    setIsCartOpen,
  } = useStore();

  if (!playingScore) return null;

  return (
    <div className="fixed inset-x-0 bottom-4 z-40 mx-auto max-w-3xl px-4">
      <div className="flex flex-col gap-3 rounded-2xl bg-card/90 p-3.5 shadow-xl backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-3 min-w-0">
          <Button
            size="icon"
            onClick={() => togglePlayScore(playingScore)}
            aria-label={isPlaying ? "Pause audio preview" : "Resume audio preview"}
            className="h-10 w-10 shrink-0 rounded-full"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-0.5" />
            )}
          </Button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <AudioLines className="h-3.5 w-3.5 shrink-0 text-brass" />
              <p className="truncate text-sm font-semibold text-foreground">
                {playingScore.title}
              </p>
              <span className="hidden sm:inline text-[11px] text-muted-foreground tabular-nums">
                {playingScore.keySignature}, {playingScore.tempoBpm} BPM
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <Slider value={[playProgress]} max={100} step={1} aria-label="Playback progress" className="flex-1" />
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {playingScore.duration}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedScore(playingScore)}
            className="h-8 rounded-lg text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Score</span>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              addToCart(playingScore, "personal");
              setIsCartOpen(true);
            }}
            className="h-8 rounded-lg text-xs"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span className="tabular-nums">{formatIdr(playingScore.priceIdr)}</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={stopAudio}
            aria-label="Close audio dock"
            className="h-8 w-8 rounded-lg text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
