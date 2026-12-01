"use client";

import React from "react";
import { MessageSquareText } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { Button } from "@/components/ui/button";

export function FloatingAiButton() {
  const { setIsAiOpen } = useStore();

  return (
    <div className="fixed bottom-5 right-20 z-40">
      <Button
        size="lg"
        onClick={() => setIsAiOpen(true)}
        className="h-12 rounded-full px-5 shadow-lg"
      >
        <MessageSquareText className="h-4 w-4" />
        <span>Ask Assistant</span>
      </Button>
    </div>
  );
}
