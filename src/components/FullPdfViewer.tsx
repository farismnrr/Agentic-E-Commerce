"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import { Loader2, AlertCircle } from "lucide-react";
import { apiFetch, readApiError } from "@/lib/api-client";
import { Skeleton } from "@/components/ui/skeleton";

GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

interface FullPdfViewerProps {
  scoreId: string;
  title: string;
}

export function FullPdfViewer({ scoreId, title }: FullPdfViewerProps) {
  const [numPages, setNumPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [renderedPages, setRenderedPages] = useState<Record<number, boolean>>({});

  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const renderedPagesRef = useRef<Set<number>>(new Set());
  const renderingPagesRef = useRef<Set<number>>(new Set());
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const pageContainerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const activeScoreIdRef = useRef<string>(scoreId);

  const renderPage = useCallback(async (pageNumber: number, targetScoreId: string) => {
    const pdfDoc = pdfDocRef.current;
    if (!pdfDoc) return;
    if (activeScoreIdRef.current !== targetScoreId) return;
    if (renderedPagesRef.current.has(pageNumber) || renderingPagesRef.current.has(pageNumber)) {
      return;
    }

    const canvas = canvasRefs.current[pageNumber - 1];
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    renderingPagesRef.current.add(pageNumber);
    try {
      const page = await pdfDoc.getPage(pageNumber);
      if (activeScoreIdRef.current !== targetScoreId || pdfDocRef.current !== pdfDoc) {
        return;
      }
      const viewport = page.getViewport({ scale: 2 });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      if (activeScoreIdRef.current !== targetScoreId || pdfDocRef.current !== pdfDoc) {
        return;
      }
      renderedPagesRef.current.add(pageNumber);
      setRenderedPages((prev) => (prev[pageNumber] ? prev : { ...prev, [pageNumber]: true }));
    } catch {
      // Ignore render cancellation on unmount or score change
    } finally {
      renderingPagesRef.current.delete(pageNumber);
    }
  }, []);

  useEffect(() => {
    activeScoreIdRef.current = scoreId;
    let cancelled = false;
    let loadingTask: ReturnType<typeof getDocument> | null = null;

    const renderedSet = renderedPagesRef.current;
    const renderingSet = renderingPagesRef.current;
    pdfDocRef.current = null;
    renderedSet.clear();
    renderingSet.clear();
    setRenderedPages({});
    setNumPages(0);
    setErrorMsg(null);
    setLoading(true);

    async function loadPdf() {
      try {
        const res = await apiFetch(`/api/scores/${encodeURIComponent(scoreId)}/download`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(await readApiError(res, "Failed to load PDF score."));
        }
        const buf = await res.arrayBuffer();
        if (cancelled) return;

        loadingTask = getDocument({ data: new Uint8Array(buf) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        pdfDocRef.current = pdfDoc;
        setNumPages(pdfDoc.numPages);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to render PDF score.");
          setLoading(false);
        }
      }
    }

    void loadPdf();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      renderedSet.clear();
      renderingSet.clear();
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [scoreId]);

  useEffect(() => {
    if (loading || numPages <= 0 || !pdfDocRef.current) return;

    void renderPage(1, scoreId);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pageNum = Number((entry.target as HTMLElement).dataset.pdfPage);
          if (Number.isInteger(pageNum) && pageNum >= 1) {
            void renderPage(pageNum, scoreId);
          }
        }
      },
      { rootMargin: "300px 0px" }
    );

    for (let idx = 0; idx < numPages; idx += 1) {
      const container = pageContainerRefs.current[idx];
      if (container) {
        observer.observe(container);
      }
    }

    return () => {
      observer.disconnect();
    };
  }, [loading, numPages, scoreId, renderPage]);

  if (loading) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground">Loading full printable PDF...</p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center">
        <AlertCircle className="h-5 w-5 text-destructive" />
        <p className="text-xs font-medium text-destructive">{errorMsg}</p>
      </div>
    );
  }

  return (
    <div data-pdf-viewer className="space-y-6">
      {Array.from({ length: numPages }, (_, idx) => {
        const pageNumber = idx + 1;
        const isRendered = Boolean(renderedPages[pageNumber]);
        return (
          <div
            key={`${scoreId}-page-${pageNumber}`}
            ref={(el) => {
              pageContainerRefs.current[idx] = el;
            }}
            data-pdf-page={pageNumber}
            className="overflow-hidden rounded-xl border border-border bg-white p-3 shadow-sm sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
              <span className="truncate font-medium text-foreground">{title}</span>
              <span className="shrink-0 tabular-nums">
                Page {pageNumber} of {numPages}
              </span>
            </div>
            {!isRendered && <Skeleton className="aspect-[1/1.414] w-full rounded-md" />}
            <canvas
              ref={(el) => {
                canvasRefs.current[idx] = el;
              }}
              className={isRendered ? "block h-auto w-full rounded-md" : "hidden"}
            />
          </div>
        );
      })}
    </div>
  );
}
