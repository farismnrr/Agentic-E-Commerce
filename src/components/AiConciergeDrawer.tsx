"use client";

import React, { useState } from "react";
import { MessageSquareText, Send, Wrench, ShoppingBag, ShieldCheck } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { runMockAgenticQuery, type AgentToolTrace } from "@/data/mock-ai";
import { type ScoreEdition, formatIdr } from "@/data/mock-scores";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  traces?: AgentToolTrace[];
  scores?: ScoreEdition[];
}

const SUGGESTED_PROMPTS = [
  "Find melancholy solo piano under Rp75k",
  "Beginner violin & piano duo for recital",
  "Add Indonesian heritage piano to cart",
];

export function AiConciergeDrawer() {
  const { isAiOpen, setIsAiOpen, addToCart, setIsCartOpen, setSelectedScore, scores } = useStore();
  const [provider, setProvider] = useState<"claude" | "codex">("claude");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! I'm the Solstave Music Assistant. Tell me your instrument, skill level, mood, or budget and I'll find matching scores for you.",
    },
  ]);

  const sendPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };

    const res = runMockAgenticQuery(trimmed);
    if (res.autoAddedScoreId) {
      const target = scores.find((s) => s.id === res.autoAddedScoreId);
      if (target) addToCart(target, "personal");
    }

    const aiMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: "assistant",
      text: res.reply,
      traces: res.traces,
      scores: res.matchedScores,
    };

    setMessages((prev) => [...prev, userMsg, aiMsg]);
    setInput("");
  };

  return (
    <Sheet open={isAiOpen} onOpenChange={setIsAiOpen}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="px-5 py-4 text-left">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <MessageSquareText className="h-4 w-4" />
            </span>
            <div>
              <SheetTitle className="text-lg font-semibold">Music Assistant</SheetTitle>
              <SheetDescription className="text-xs">
                Find sheet music by instrument, mood, or budget
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <Separator />

        <div className="flex items-center justify-between bg-muted px-5 py-2.5">
          <span className="text-xs font-medium text-muted-foreground">Active runtime</span>
          <Tabs value={provider} onValueChange={(v) => setProvider(v as "claude" | "codex")}>
            <TabsList className="h-8">
              <TabsTrigger value="claude" className="text-[11px]">
                Claude Default
              </TabsTrigger>
              <TabsTrigger value="codex" className="text-[11px]">
                Codex Reasoning
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <Separator />

        <ScrollArea className="flex-1 p-5">
          <div className="space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                {msg.traces && msg.traces.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    {msg.traces.map((t) => (
                      <Badge
                        key={`${t.tool}-${t.summary}`}
                        variant="secondary"
                        className="text-[10px] font-normal text-primary"
                      >
                        <Wrench className="mr-1 h-2.5 w-2.5" />
                        {t.tool}: {t.summary}
                      </Badge>
                    ))}
                  </div>
                )}

                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {msg.text}
                </div>

                {msg.scores && msg.scores.length > 0 && (
                  <div className="mt-2.5 w-full space-y-2">
                    {msg.scores.map((score) => (
                      <div
                        key={score.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-muted p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedScore(score)}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <p className="truncate text-sm font-semibold text-foreground hover:text-primary">
                            {score.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {score.instrument}, {score.difficulty},{" "}
                            <span className="tabular-nums">{formatIdr(score.priceIdr)}</span>
                          </p>
                        </button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => addToCart(score, "personal")}
                          className="h-8 shrink-0 text-xs"
                        >
                          <ShoppingBag className="h-3 w-3" />
                          <span>Add</span>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>

        <Separator />

        <div className="bg-muted/60 p-4">
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {SUGGESTED_PROMPTS.map((p) => (
              <Button
                key={p}
                variant="outline"
                size="sm"
                onClick={() => sendPrompt(p)}
                className="h-7 rounded-full bg-card px-2.5 text-[11px] text-muted-foreground hover:text-primary"
              >
                {p}
              </Button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="flex items-center gap-2"
          >
            <Input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for a song, instrument, key, or budget..."
              className="bg-card"
            />
            <Button type="submit" size="icon" aria-label="Send message">
              <Send className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <span>You will always confirm payment before any purchase</span>
            </span>
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                setIsAiOpen(false);
                setIsCartOpen(true);
              }}
              className="h-auto p-0 text-[11px]"
            >
              Review Cart
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
