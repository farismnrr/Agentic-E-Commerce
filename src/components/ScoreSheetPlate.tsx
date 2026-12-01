"use client";

import React from "react";
import { Lock } from "lucide-react";
import type { ScoreEdition } from "@/data/mock-scores";
import { Button } from "@/components/ui/button";

interface ScoreSheetPlateProps {
  score: ScoreEdition;
  pageNumber?: number;
  compact?: boolean;
  activeBar?: number | null;
  locked?: boolean;
  onUnlockClick?: () => void;
}

export function ScoreSheetPlate({
  score,
  pageNumber = 1,
  compact = false,
  activeBar = null,
  locked = false,
  onUnlockClick,
}: ScoreSheetPlateProps) {
  const systems = compact ? [0, 1, 2] : [0, 1, 2, 3];
  const barWidth = 175;

  return (
    <div
      className={`relative overflow-hidden bg-white text-[#111827] ${
        compact ? "rounded-lg p-3 shadow-xs" : "rounded-xl border border-border p-6 sm:p-10 shadow-sm"
      }`}
    >
      {/* Header on Page 1 */}
      {pageNumber === 1 ? (
        <div className={compact ? "mb-2 text-center" : "mb-6 text-center"}>
          <p className={`font-semibold tracking-tight ${compact ? "text-[10px] truncate" : "text-lg sm:text-xl"}`}>
            {score.title}
          </p>
          <div className={`mt-0.5 flex items-center justify-between text-[#4B5563] ${compact ? "text-[8px]" : "text-xs mt-2"}`}>
            <span>Andante, ♩ = {score.tempoBpm}</span>
            <span>{score.composer}</span>
          </div>
        </div>
      ) : (
        <div className="mb-4 flex items-center justify-between text-[11px] text-[#4B5563]">
          <span className="truncate font-medium">{score.title}</span>
          <span className="tabular-nums">Page {pageNumber}</span>
        </div>
      )}

      {/* Engraved Grand Staff Systems */}
      <div className={locked ? "select-none blur-[4px] opacity-60 transition-opacity" : ""}>
        <svg
          viewBox={`0 0 400 ${systems.length * 74 + 10}`}
          className="w-full"
          aria-label={`Sheet music preview page ${pageNumber} for ${score.title}`}
        >
          {systems.map((sys) => {
            const y0 = 10 + sys * 74;
            const leftBarIdx = (pageNumber - 1) * systems.length * 2 + sys * 2 + 1;
            const rightBarIdx = leftBarIdx + 1;
            return (
              <g key={sys}>
                {/* Active Measure Playhead Highlight */}
                {activeBar === leftBarIdx && (
                  <rect
                    x="22"
                    y={y0 - 4}
                    width={barWidth}
                    height="56"
                    rx="4"
                    fill="#1B3B6F"
                    fillOpacity="0.1"
                  />
                )}
                {activeBar === rightBarIdx && (
                  <rect
                    x={22 + barWidth}
                    y={y0 - 4}
                    width={barWidth}
                    height="56"
                    rx="4"
                    fill="#1B3B6F"
                    fillOpacity="0.1"
                  />
                )}

                {/* Treble Staff (5 lines) */}
                {[0, 1, 2, 3, 4].map((line) => (
                  <line
                    key={`t-${line}`}
                    x1="20"
                    y1={y0 + line * 4.5}
                    x2="380"
                    y2={y0 + line * 4.5}
                    stroke="#94A3B8"
                    strokeWidth="0.7"
                  />
                ))}

                {/* Bass Staff (5 lines) */}
                {[0, 1, 2, 3, 4].map((line) => (
                  <line
                    key={`b-${line}`}
                    x1="20"
                    y1={y0 + 30 + line * 4.5}
                    x2="380"
                    y2={y0 + 30 + line * 4.5}
                    stroke="#94A3B8"
                    strokeWidth="0.7"
                  />
                ))}

                {/* Grand Staff Bracket & Barlines */}
                <line x1="20" y1={y0} x2="20" y2={y0 + 48} stroke="#111827" strokeWidth="1.4" />
                <line x1="200" y1={y0} x2="200" y2={y0 + 48} stroke="#475569" strokeWidth="0.8" />
                <line x1="380" y1={y0} x2="380" y2={y0 + 48} stroke="#111827" strokeWidth="1.4" />

                {/* Measure numbers */}
                {!compact && (
                  <text x="23" y={y0 - 3} fontSize="7" fill="#64748B">
                    {leftBarIdx}
                  </text>
                )}

                {/* Engraved Notes & Beams */}
                {[44, 72, 100, 128, 156, 222, 250, 278, 306, 338].map((x, idx) => {
                  const seedOffset = (score.tempoBpm + pageNumber * 3 + sys * 5 + idx * 2) % 5;
                  const ty = y0 + seedOffset * 4.2;
                  const by = y0 + 32 + ((seedOffset + 2) % 4) * 4.2;
                  const isLeftGroup = idx % 2 === 0;
                  return (
                    <g key={x}>
                      <ellipse cx={x} cy={ty} rx="2.8" ry="2" fill="#111827" />
                      <line x1={x + 2.4} y1={ty} x2={x + 2.4} y2={ty - 12} stroke="#111827" strokeWidth="0.9" />
                      {isLeftGroup && idx < 9 && (
                        <line
                          x1={x + 2.4}
                          y1={ty - 12}
                          x2={x + 30.4}
                          y2={y0 + ((score.tempoBpm + pageNumber * 3 + sys * 5 + (idx + 1) * 2) % 5) * 4.2 - 12}
                          stroke="#111827"
                          strokeWidth="1.8"
                        />
                      )}
                      <ellipse cx={x} cy={by} rx="2.8" ry="2" fill="#111827" />
                      <line x1={x - 2.4} y1={by} x2={x - 2.4} y2={by + 12} stroke="#111827" strokeWidth="0.9" />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Watermark on non-compact preview */}
      {!compact && !locked && (
        <div className="pointer-events-none mt-2 flex items-center justify-between text-[11px] text-[#64748B]">
          <span>Solstave Critical Edition ({score.catalogNo})</span>
          <span>Page {pageNumber} of {score.pages}</span>
        </div>
      )}

      {/* Paywall Lock Overlay for Page 3+ when not owned */}
      {locked && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/65 p-6 text-center backdrop-blur-[2px]">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Lock className="h-5 w-5" />
          </div>
          <p className="mt-3 text-base font-semibold text-[#111827]">
            Page {pageNumber} of {score.pages} is locked
          </p>
          <p className="mt-1 max-w-xs text-xs text-[#4B5563]">
            Purchase this edition to unlock all {score.pages} pages and download the full printable PDF.
          </p>
          {onUnlockClick && (
            <Button size="sm" onClick={onUnlockClick} className="mt-4">
              Unlock Full Score
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
