"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Search } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatIdr } from "@/data/scores";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const INTENT_CHIPS = [
  "Free beginner anime piano",
  "Intermediate Genshin soundtrack",
  "Fingerstyle acoustic guitar",
  "Tokyo Ghoul Unravel piano",
];

export function HeroSection() {
  const { scores, setIsAiOpen, openAiWithPrompt } = useStore();
  const [input, setInput] = useState("");
  const featured = scores.find((s) => s.id === "unravel-tokyo-ghoul-full") ?? scores[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q) {
      setIsAiOpen(true);
      return;
    }
    openAiWithPrompt(q);
    setInput("");
  };

  return (
    <section className="border-b border-border bg-card">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8 lg:py-16">
        <div className="lg:col-span-6">
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-[3.4rem]">
            Sheet music ready for your stand.
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
            Clean printable PDFs with instant page-1 previews and a search assistant that
            understands instrument, difficulty, and mood.
          </p>

          <form id="hero-search" onSubmit={handleSubmit} className="mt-7 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Describe mood, instrument, difficulty, or budget..."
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
                onClick={() => openAiWithPrompt(chip)}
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

        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-2xl bg-muted">
            <img
              src="/images/hero-piano-score.webp"
              alt="Grand piano music desk holding classical sheet music"
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="aspect-[10/7] w-full object-cover"
            />
            {featured && (
              <div className="flex flex-col gap-3 bg-card/95 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-primary tabular-nums">
                    {featured.catalogNo} · {featured.composer}
                  </p>
                  <p className="truncate text-lg font-medium text-foreground">{featured.title}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button size="sm" asChild className="rounded-full">
                    <Link href={`/scores/${featured.id}`}>
                      <BookOpen className="h-3.5 w-3.5" />
                      <span className="tabular-nums">Preview · {formatIdr(featured.priceIdr)}</span>
                    </Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
