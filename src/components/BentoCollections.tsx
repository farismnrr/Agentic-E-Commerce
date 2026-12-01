"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { Button } from "@/components/ui/button";

export function BentoCollections() {
  const { collections, activeCollection, setActiveCollection } = useStore();
  const visibleCollections = collections.filter((c) => c.featuredOnHome);

  const handleSelect = (id: string) => {
    setActiveCollection(activeCollection === id ? "All" : id);
    document.getElementById("catalogue")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section id="collections" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Featured Collections
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick a collection to filter the catalog by instrument and style.
          </p>
        </div>
        {activeCollection !== "All" && (
          <Button variant="link" size="sm" onClick={() => setActiveCollection("All")}>
            Show all collections
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {visibleCollections.map((col) => {
          const isSelected = activeCollection === col.id;
          const count = col.scoreCount;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => handleSelect(col.id)}
              className={`group relative overflow-hidden rounded-2xl text-left cursor-pointer ${
                col.span
              } ${isSelected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}
            >
              <img
                src={col.imageUrl}
                alt={col.title}
                loading="lazy"
                decoding="async"
                className="h-52 w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 text-white">
                <div>
                  <span className="text-[11px] text-white/75 tabular-nums">
                    {count} {count === 1 ? "score" : "scores"}
                  </span>
                  <h3 className="mt-0.5 text-xl font-semibold">{col.title}</h3>
                  <p className="mt-0.5 text-xs text-white/80">{col.subtitle}</p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors group-hover:bg-white group-hover:text-foreground">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
