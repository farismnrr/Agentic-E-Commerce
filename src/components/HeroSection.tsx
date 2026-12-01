"use client";

import React, { useState } from "react";
import { ArrowRight, Play, Pause, BookOpen, Search } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { MOCK_SCORES, formatIdr } from "@/data/mock-scores";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const INTENT_CHIPS = [
  "Melancholy solo piano under Rp75k",
  "Beginner violin & piano duo",
  "Indonesian heritage piano",
  "Jazz piano transcription",
];

export function HeroSection() {
  const {
    setSearchQuery,
    setIsAiOpen,
    setSelectedScore,
    playingScore,
    isPlaying,
    togglePlayScore,
  } = useStore();
  const [input, setInput] = useState("");
  const featured = MOCK_SCORES[0];
  const isFeaturedPlaying = playingScore?.id === featured.id && isPlaying;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setSearchQuery(input.trim());
    document.getElementById("catalogue")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="border-b border-border bg-card">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8 lg:py-16">
        {/* Left: Editorial Copy & Natural-Language Search */}
        <div className="lg:col-span-6">
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-[3.4rem]">
            Sheet music ready for your stand.
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
            Clean printable PDFs with instant audio previews and a search assistant that
            understands instrument, difficulty, and mood.
          </p>

          <form id="hero-search" onSubmit={handleSubmit} className="mt-7 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setSearchQuery(e.target.value);
                }}
                placeholder="Describe mood, instrument, grade, or budget..."
                className="h-11 rounded-xl bg-background pl-10"
              />
            </div>
            <Button type="submit" size="lg" className="h-11 rounded-xl px-5">
              <span>Search</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            {INTENT_CHIPS.map((chip) => (
              <Button
                key={chip}
                variant="ghost"
                size="sm"
                onClick={() => {
                  setInput(chip);
                  setSearchQuery(chip);
                  document.getElementById("catalogue")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="h-7 rounded-full bg-muted px-3 text-xs text-muted-foreground hover:text-foreground"
              >
                {chip}
              </Button>
            ))}
            <Button
              variant="link"
              size="sm"
              onClick={() => setIsAiOpen(true)}
              className="h-7 px-2 text-xs text-primary"
            >
              Ask Assistant
            </Button>
          </div>
        </div>

        {/* Right: Borderless FLUX 3 Editorial Photography + Caption Strip */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-2xl bg-muted">
            <img
              src="/images/hero-piano-score.webp"
              alt="Grand piano music desk holding engraved classical sheet music"
              className="aspect-[10/7] w-full object-cover"
            />
            <div className="flex flex-col gap-3 bg-card/95 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-primary tabular-nums">
                  {featured.catalogNo} {featured.composer}
                </p>
                <p className="text-lg font-medium text-foreground">{featured.title}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => togglePlayScore(featured)}
                  className="rounded-full"
                >
                  {isFeaturedPlaying ? (
                    <Pause className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Play className="h-3.5 w-3.5 text-primary" />
                  )}
                  <span>{isFeaturedPlaying ? "Pause" : "Listen"}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={() => setSelectedScore(featured)}
                  className="rounded-full"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{formatIdr(featured.priceIdr)}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
