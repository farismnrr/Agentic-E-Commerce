"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Send,
  ShoppingBag,
  ShieldCheck,
  MessageSquareText,
  Wrench,
  Loader2,
  Check,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, readApiError } from "@/lib/api-client";
import { useStore, type ChatMessage } from "@/context/StoreContext";
import { formatIdr, type ScoreEdition } from "@/data/scores";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

const STARTER_PROMPTS = [
  "Free beginner piano sheet music",
  "Intermediate Genshin Impact or anime piano",
  "Fingerstyle acoustic guitar under Rp 45k",
];

export function AiConciergeDrawer() {
  const {
    isAiOpen,
    setIsAiOpen,
    pendingAiPrompt,
    setPendingAiPrompt,
    aiMessages: messages,
    setAiMessages: setMessages,
    cart,
    cartCount,
    ownedScoreIds,
    addToCart,
    setIsCartOpen,
  } = useStore();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, sending]);

  useEffect(() => {
    if (!isAiOpen) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [isAiOpen]);

  const sendPrompt = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sendingRef.current) return;
    sendingRef.current = true;

    const recentHistory = messagesRef.current.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await apiFetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, history: recentHistory }),
      });

      if (!res.ok) {
        const msg = await readApiError(res, "Assistant could not respond right now.");
        toast.error(msg);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: msg,
          },
        ]);
        return;
      }

      const body = (await res.json().catch(() => ({}))) as {
        reply?: string;
        traces?: { tool: string; summary: string }[];
        matchedScores?: ScoreEdition[];
        autoAddScoreId?: string | null;
      };

      const matched = body.matchedScores ?? [];
      if (body.autoAddScoreId) {
        const target = matched.find((s) => s.id === body.autoAddScoreId);
        if (target) {
          addToCart(target);
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: body.reply ?? "Here are matching sheet music editions from our catalog.",
          traces: body.traces,
          scores: matched,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error contacting assistant.";
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text: msg,
        },
      ]);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [setMessages, addToCart]);

  useEffect(() => {
    if (isAiOpen && pendingAiPrompt && !sendingRef.current) {
      const prompt = pendingAiPrompt;
      setPendingAiPrompt(null);
      void sendPrompt(prompt);
    }
  }, [isAiOpen, pendingAiPrompt, setPendingAiPrompt, sendPrompt]);

  return (
    <Sheet open={isAiOpen} onOpenChange={setIsAiOpen}>
      <SheetContent className="flex h-dvh w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <SheetHeader className="shrink-0 px-5 py-4 pr-12 text-left">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <MessageSquareText className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <SheetTitle className="text-lg font-semibold leading-tight">
                Music Assistant
              </SheetTitle>
              <SheetDescription className="truncate text-xs">
                Find sheet music by instrument, mood, or budget
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <Separator className="shrink-0" />

        <div
          ref={scrollRef}
          data-chat-scroll
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-4"
        >
          <div className="space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex min-w-0 flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                {msg.traces && msg.traces.length > 0 && (
                  <div className="mb-1.5 flex max-w-full flex-wrap gap-1.5">
                    {msg.traces.map((t) => (
                      <Badge
                        key={`${t.tool}-${t.summary}`}
                        variant="secondary"
                        className="max-w-full whitespace-normal break-words text-[10px] font-normal text-primary"
                      >
                        <Wrench className="mr-1 h-2.5 w-2.5 shrink-0" />
                        <span>{t.summary}</span>
                      </Badge>
                    ))}
                  </div>
                )}

                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words [overflow-wrap:anywhere] ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <ChatMarkdown content={msg.text} />
                  ) : (
                    msg.text
                  )}
                </div>

                {msg.scores && msg.scores.length > 0 && (
                  <div className="mt-2.5 w-full min-w-0 space-y-2">
                    {msg.scores.map((score) => {
                      const inCart = cart.some((c) => c.score.id === score.id);
                      const isUnlocked = score.isFree || ownedScoreIds.includes(score.id);
                      return (
                        <div
                          key={score.id}
                          className="flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-xl border border-border/60 bg-card p-3"
                        >
                          <Link
                            href={`/scores/${score.id}`}
                            onClick={() => setIsAiOpen(false)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate text-sm font-semibold text-foreground hover:text-primary">
                              {score.title}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {score.instrument} · {score.difficulty} ·{" "}
                              <span className="font-medium text-foreground tabular-nums">
                                {score.isFree ? "Free PDF" : formatIdr(score.priceIdr)}
                              </span>
                            </p>
                          </Link>

                          {isUnlocked ? (
                            <Button asChild size="sm" variant="secondary" className="h-8 shrink-0 text-xs">
                              <a href={`/api/scores/${encodeURIComponent(score.id)}/download`}>
                                <Download className="h-3.5 w-3.5" />
                                <span>PDF</span>
                              </a>
                            </Button>
                          ) : inCart ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setIsAiOpen(false);
                                setIsCartOpen(true);
                              }}
                              className="h-8 shrink-0 text-xs"
                            >
                              <Check className="h-3.5 w-3.5 text-primary" />
                              <span>In Cart</span>
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => addToCart(score)}
                              className="h-8 shrink-0 text-xs"
                            >
                              <ShoppingBag className="h-3.5 w-3.5" />
                              <span>Add to Cart</span>
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="inline-flex items-center gap-2 rounded-2xl bg-muted px-4 py-2.5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Searching catalog...</span>
              </div>
            )}
          </div>
        </div>

        <div
          data-chat-composer
          className="shrink-0 border-t border-border bg-muted/60 p-4"
        >
          {messages.length <= 1 && (
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((sp) => (
                <Button
                  key={sp}
                  variant="outline"
                  size="sm"
                  onClick={() => void sendPrompt(sp)}
                  className="h-7 rounded-full bg-card text-[11px] text-muted-foreground"
                >
                  {sp}
                </Button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(input);
            }}
            className="flex items-center gap-2"
          >
            <Input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for a song, or say 'add Unravel to cart'..."
              className="bg-card"
              disabled={sending}
            />
            <Button type="submit" size="icon" aria-label="Send message" disabled={sending}>
              <Send className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>You confirm payment before purchase</span>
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
              Review Cart{cartCount > 0 ? ` (${cartCount})` : ""}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
