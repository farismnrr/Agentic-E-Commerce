"use client";

import React from "react";
import { Lock } from "lucide-react";
import type { ScoreEdition } from "@/data/scores";
import { Button } from "@/components/ui/button";

interface ScoreSheetPlateProps {
  score: ScoreEdition;
  pageNumber?: number;
  compact?: boolean;
  locked?: boolean;
  priority?: boolean;
  onUnlockClick?: () => void;
}

export function ScoreSheetPlate({
  score,
  pageNumber = 1,
  compact = false,
  locked = false,
  priority = false,
  onUnlockClick,
}: ScoreSheetPlateProps) {
  return (
    <div
      className={`relative overflow-hidden bg-white text-[#111827] ${
        compact ? "rounded-lg p-2 shadow-xs" : "rounded-xl border border-border p-4 sm:p-6 shadow-sm"
      }`}
    >
      {pageNumber === 1 && score.previewImageUrl ? (
        <div className={locked ? "select-none blur-[4px] opacity-60 transition-opacity" : ""}>
          <img
            src={score.previewImageUrl}
            alt={`${score.title} — Page 1`}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            className={`w-full object-contain ${compact ? "aspect-[3/4] object-top object-cover rounded" : "rounded-md"}`}
          />
        </div>
      ) : (
        <div
          className={`flex flex-col justify-between rounded-md border border-border/60 bg-muted/30 p-6 ${
            compact ? "aspect-[3/4]" : "min-h-[420px]"
          } ${locked ? "select-none blur-[4px] opacity-60 transition-opacity" : ""}`}
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="truncate font-medium">{score.title}</span>
            <span className="tabular-nums">Page {pageNumber}</span>
          </div>
          <div className="my-auto space-y-3 py-8 text-center">
            <p className="text-sm font-medium text-foreground">{score.title}</p>
            <p className="text-xs text-muted-foreground">
              {score.composer} · {score.pages} pages PDF
            </p>
          </div>
          <div className="text-center text-[11px] text-muted-foreground">
            Solstave Printable PDF
          </div>
        </div>
      )}

      {locked && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 p-6 text-center backdrop-blur-[2px]">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
            <Lock className="h-5 w-5" />
          </div>
          <p className="text-lg font-semibold text-foreground">
            Page {pageNumber} of {score.pages}
          </p>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            Purchase this score to download the complete unwatermarked PDF.
          </p>
          {onUnlockClick && (
            <Button size="sm" onClick={onUnlockClick} className="mt-4 rounded-full">
              Unlock Full PDF
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
