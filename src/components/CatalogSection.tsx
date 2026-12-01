"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Play, Pause, Eye, ShoppingBag, X, Bookmark, FileText } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/mock-scores";
import { ScoreSheetPlate } from "@/components/ScoreSheetPlate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const INSTRUMENTS = ["All", "Solo Piano", "String Quartet", "Classical Guitar", "Jazz Piano", "Violin & Piano"];
const DIFFICULTIES = ["All", "Beginner", "Intermediate", "Advanced", "Concert"];

export function CatalogSection() {
  const {
    scores,
    activeInstrument,
    setActiveInstrument,
    activeDifficulty,
    setActiveDifficulty,
    activeCollection,
    setActiveCollection,
    searchQuery,
    setSearchQuery,
    addToCart,
    setIsCartOpen,
    playingScore,
    isPlaying,
    togglePlayScore,
    savedScoreIds,
    toggleSaveScore,
  } = useStore();

  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc">("featured");

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scores.filter((s) => {
      if (activeInstrument !== "All" && s.instrument !== activeInstrument) return false;
      if (activeDifficulty !== "All" && s.difficulty !== activeDifficulty) return false;
      if (activeCollection !== "All" && s.collection !== activeCollection) return false;
      if (q) {
        const hay = `${s.title} ${s.composer} ${s.instrument} ${s.difficulty} ${s.era} ${s.keySignature} ${s.moods.join(" ")} ${s.occasions.join(" ")}`.toLowerCase();
        const priceMatch = q.match(/(?:under|<|max)\s*(?:rp\.?\s*)?(\d+)(?:k|\.000)?/);
        if (priceMatch) {
          let maxPrice = parseInt(priceMatch[1], 10);
          if (maxPrice < 1000) maxPrice *= 1000;
          if (s.priceIdr > maxPrice) return false;
        }
        const words = q
          .replace(/(?:under|<|max)\s*(?:rp\.?\s*)?\d+(?:k|\.000)?/g, "")
          .split(/\s+/)
          .filter((w) => w.length > 2 && !["and", "with", "for", "the", "duo"].includes(w));
        if (words.length > 0 && !words.some((w) => hay.includes(w))) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === "price-asc") return [...list].sort((a, b) => a.priceIdr - b.priceIdr);
    if (sortBy === "price-desc") return [...list].sort((a, b) => b.priceIdr - a.priceIdr);
    return list;
  }, [scores, activeInstrument, activeDifficulty, activeCollection, searchQuery, sortBy]);

  const savedScoreIdSet = useMemo(() => new Set(savedScoreIds), [savedScoreIds]);

  const hasFilters =
    activeInstrument !== "All" ||
    activeDifficulty !== "All" ||
    activeCollection !== "All" ||
    searchQuery.trim() !== "";

  return (
    <section id="catalogue" className="mx-auto max-w-7xl px-4 pb-24 pt-4 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Score Catalog
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Showing <span className="tabular-nums text-foreground font-medium">{filtered.length}</span>{" "}
            digital scores
            {searchQuery ? ` matching "${searchQuery}"` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasFilters && (
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => {
                setActiveInstrument("All");
                setActiveDifficulty("All");
                setActiveCollection("All");
                setSearchQuery("");
              }}
            >
              <X className="h-3.5 w-3.5" />
              <span>Reset filters</span>
            </Button>
          )}
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
            <SelectTrigger className="h-8 w-44 rounded-full bg-card text-xs">
              <SelectValue placeholder="Sort editions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="featured">Sort: Featured</SelectItem>
              <SelectItem value="price-asc">Price: Low to High</SelectItem>
              <SelectItem value="price-desc">Price: High to Low</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Separator className="mb-6" />

      {/* Filter Chips */}
      <div className="mb-8 flex flex-col gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {INSTRUMENTS.map((inst) => (
            <Button
              key={inst}
              size="sm"
              variant={activeInstrument === inst ? "default" : "outline"}
              onClick={() => setActiveInstrument(inst)}
              className="shrink-0 rounded-full text-xs"
            >
              {inst}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {DIFFICULTIES.map((diff) => (
            <Button
              key={diff}
              size="sm"
              variant={activeDifficulty === diff ? "secondary" : "ghost"}
              onClick={() => setActiveDifficulty(diff)}
              className="h-7 shrink-0 rounded-full text-xs"
            >
              {diff === "All" ? "All Levels" : diff}
            </Button>
          ))}
        </div>
      </div>

      {/* MuseScore-Style Sheet Music Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-card p-12 text-center">
          <p className="text-xl font-medium text-foreground">No matching scores found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try clearing your search or adjusting the instrument and difficulty filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((score) => {
            const isScorePlaying = playingScore?.id === score.id && isPlaying;
            return (
              <article key={score.id} className="group flex flex-col">
                {/* Engraved Sheet Preview Canvas */}
                <div className="relative overflow-hidden rounded-2xl bg-muted p-4 transition-colors group-hover:bg-secondary/70">
                  <Link href={`/scores/${score.id}`} className="block">
                    <ScoreSheetPlate score={score} pageNumber={1} compact />
                  </Link>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <FileText className="h-3 w-3" />
                      <span>
                        {score.pages} pages, {score.duration}
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="secondary"
                        onClick={() => toggleSaveScore(score.id)}
                        aria-label={`Bookmark ${score.title}`}
                        className="h-7 w-7 rounded-full bg-card/95 shadow-xs"
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 ${
                            savedScoreIdSet.has(score.id)
                              ? "fill-primary text-primary"
                              : "text-muted-foreground"
                          }`}
                        />
                      </Button>
                      <Button
                        size="icon"
                        variant="secondary"
                        onClick={() => togglePlayScore(score)}
                        aria-label={`Play audio preview for ${score.title}`}
                        className="h-7 w-7 rounded-full bg-card/95 text-primary shadow-xs"
                      >
                        {isScorePlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5 translate-x-0.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Metadata & Actions */}
                <div className="mt-3.5 flex flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="truncate">{score.composer}</span>
                      <span className="shrink-0 tabular-nums">{score.keySignature}</span>
                    </div>
                    <Link
                      href={`/scores/${score.id}`}
                      className="mt-1 block text-base font-semibold leading-snug text-foreground hover:text-primary"
                    >
                      {score.title}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className="text-[11px] font-normal">
                        {score.instrument}
                      </Badge>
                      <Badge variant="outline" className="text-[11px] font-normal">
                        {score.difficulty}
                      </Badge>
                      {score.isUrtext && (
                        <Badge className="text-[11px] font-normal">Urtext</Badge>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between pt-1">
                    <span className="text-sm font-semibold text-foreground tabular-nums">
                      {formatIdr(score.priceIdr)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="sm" asChild className="h-8 px-2.5 text-xs">
                        <Link href={`/scores/${score.id}`}>
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Sheet</span>
                        </Link>
                      </Button>
                      <Button
                        size="icon"
                        onClick={() => {
                          addToCart(score, "personal");
                          setIsCartOpen(true);
                        }}
                        aria-label={`Add ${score.title} to cart`}
                        className="h-8 w-8 rounded-lg"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
