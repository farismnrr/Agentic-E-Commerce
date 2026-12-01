"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Eye, ShoppingBag, X, Bookmark, FileText, Download } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/scores";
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

const INSTRUMENTS = ["All", "Solo Piano", "Classical Guitar", "Jazz Piano"];
const DIFFICULTIES = ["All", "Beginner", "Intermediate", "Advanced", "Concert"];
const PRICE_TYPES: { id: "all" | "free" | "paid"; label: string }[] = [
  { id: "all", label: "All Prices" },
  { id: "free", label: "Free" },
  { id: "paid", label: "Paid" },
];

export function CatalogSection() {
  const {
    scores,
    loadingCatalog,
    activeInstrument,
    setActiveInstrument,
    activeDifficulty,
    setActiveDifficulty,
    activeCollection,
    setActiveCollection,
    activePriceType,
    setActivePriceType,
    searchQuery,
    setSearchQuery,
    addToCart,
    setIsCartOpen,
    savedScoreIds,
    ownedScoreIds,
    toggleSaveScore,
  } = useStore();

  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc">("featured");

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scores.filter((s) => {
      if (activeInstrument !== "All" && s.instrument !== activeInstrument) return false;
      if (activeDifficulty !== "All" && s.difficulty !== activeDifficulty) return false;
      if (
        activeCollection !== "All" &&
        s.collection !== activeCollection &&
        !(s.collectionIds ?? []).includes(activeCollection)
      ) {
        return false;
      }
      if (activePriceType === "free" && !s.isFree) return false;
      if (activePriceType === "paid" && s.isFree) return false;

      if (q) {
        if (q.includes("free") && !s.isFree) return false;
        const hay =
          `${s.title} ${s.composer} ${s.instrument} ${s.difficulty} ${s.era} ${s.keySignature} ${s.description}`.toLowerCase();
        const priceMatch = q.match(/(?:under|<|max)\s*(?:rp\.?\s*)?(\d+)(?:k|\.000)?/);
        if (priceMatch) {
          let maxPrice = parseInt(priceMatch[1], 10);
          if (maxPrice < 1000) maxPrice *= 1000;
          if (s.priceIdr > maxPrice) return false;
        }
        const words = q
          .replace(/(?:under|<|max)\s*(?:rp\.?\s*)?\d+(?:k|\.000)?/g, "")
          .split(/\s+/)
          .filter(
            (w) =>
              w.length > 2 &&
              !["and", "with", "for", "the", "free", "sheet", "music"].includes(w)
          );
        if (words.length > 0 && !words.some((w) => hay.includes(w))) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === "price-asc") return [...list].sort((a, b) => a.priceIdr - b.priceIdr);
    if (sortBy === "price-desc") return [...list].sort((a, b) => b.priceIdr - a.priceIdr);
    return list;
  }, [
    scores,
    activeInstrument,
    activeDifficulty,
    activeCollection,
    activePriceType,
    searchQuery,
    sortBy,
  ]);

  const savedScoreIdSet = useMemo(() => new Set(savedScoreIds), [savedScoreIds]);
  const ownedScoreIdSet = useMemo(() => new Set(ownedScoreIds), [ownedScoreIds]);

  const hasFilters =
    activeInstrument !== "All" ||
    activeDifficulty !== "All" ||
    activeCollection !== "All" ||
    activePriceType !== "all" ||
    searchQuery.trim() !== "";

  return (
    <section id="catalogue" className="mx-auto max-w-7xl px-4 pb-24 pt-4 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Score Catalog
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {loadingCatalog ? (
              "Loading PDF catalog..."
            ) : (
              <>
                Showing{" "}
                <span className="tabular-nums font-medium text-foreground">{filtered.length}</span>{" "}
                digital PDF scores
                {searchQuery ? ` matching "${searchQuery}"` : ""}
              </>
            )}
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
                setActivePriceType("all");
                setSearchQuery("");
              }}
            >
              <X className="h-3.5 w-3.5" />
              <span>Reset filters</span>
            </Button>
          )}
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
            <SelectTrigger className="h-8 w-44 rounded-full bg-card text-xs">
              <SelectValue placeholder="Sort scores" />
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

      <div className="mb-8 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {INSTRUMENTS.map((inst) => (
            <Button
              key={inst}
              variant={activeInstrument === inst ? "default" : "ghost"}
              size="sm"
              onClick={() => setActiveInstrument(inst)}
              className={`h-8 rounded-full text-xs ${
                activeInstrument === inst ? "" : "bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {inst}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTIES.map((diff) => (
            <Button
              key={diff}
              variant={activeDifficulty === diff ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveDifficulty(diff)}
              className="h-7 rounded-full text-xs"
            >
              {diff === "All" ? "All Levels" : diff}
            </Button>
          ))}
          <Separator orientation="vertical" className="mx-1 h-4" />
          {PRICE_TYPES.map((pt) => (
            <Button
              key={pt.id}
              variant={activePriceType === pt.id ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActivePriceType(pt.id)}
              className="h-7 rounded-full text-xs"
            >
              {pt.label}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length === 0 && !loadingCatalog ? (
        <div className="rounded-2xl bg-card p-14 text-center">
          <p className="text-xl font-medium text-foreground">No matching scores found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try resetting the filters or asking the Music Assistant.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((score) => {
            const isUnlocked = score.isFree || ownedScoreIdSet.has(score.id);
            return (
              <article key={score.id} className="group flex flex-col">
                <div className="relative overflow-hidden rounded-xl bg-muted p-3 transition-colors group-hover:bg-secondary/60">
                  <Link href={`/scores/${score.id}`} className="block">
                    <ScoreSheetPlate score={score} pageNumber={1} compact />
                  </Link>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <FileText className="h-3 w-3" />
                      <span>{score.pages} pages PDF</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="secondary"
                        onClick={() => void toggleSaveScore(score.id)}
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
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/scores/${score.id}`}
                      className="text-base font-medium leading-snug text-foreground hover:text-primary"
                    >
                      {score.title}
                    </Link>
                    <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                      {formatIdr(score.priceIdr)}
                    </span>
                  </div>

                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {score.composer} · {score.instrument}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {score.isFree && (
                      <Badge className="text-[11px] font-normal">Free</Badge>
                    )}
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      {score.difficulty}
                    </Badge>
                    <Badge variant="outline" className="text-[11px] font-normal">
                      {score.keySignature}
                    </Badge>
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-4">
                    <Button variant="outline" size="sm" asChild className="flex-1 rounded-lg text-xs">
                      <Link href={`/scores/${score.id}`}>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </Link>
                    </Button>
                    {isUnlocked ? (
                      <Button asChild size="sm" className="flex-1 rounded-lg text-xs">
                        <a href={`/api/scores/${encodeURIComponent(score.id)}/download`}>
                          <Download className="h-3.5 w-3.5" />
                          <span>Download PDF</span>
                        </a>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => {
                          addToCart(score);
                          setIsCartOpen(true);
                        }}
                        className="flex-1 rounded-lg text-xs"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </Button>
                    )}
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
