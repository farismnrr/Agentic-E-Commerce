"use client";

import React, { useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  FileEdit,
  CheckCircle2,
  ArrowLeft,
  Lock,
  Upload,
  X,
  Undo2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { toast } from "sonner";
import { apiFetch, readApiError } from "@/lib/api-client";
import {
  formatIdr,
  type Difficulty,
  type ScoreEdition,
} from "@/data/scores";
import { ScoreSheetPlate } from "@/components/ScoreSheetPlate";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function CmsScoresView() {
  const { scores, createScore, updateScore, deleteScore } = useStore();
  const [query, setQuery] = useState("");
  const [instrumentFilter, setInstrumentFilter] = useState("All");

  // Full Two-Column Editor mode (null = list view)
  const [mode, setMode] = useState<"list" | "edit">("list");
  const [editingScore, setEditingScore] = useState<ScoreEdition | null>(null);

  const [formTitle, setFormTitle] = useState("");
  const [formComposer, setFormComposer] = useState("");
  const [formArranger, setFormArranger] = useState("Urtext Critical Edition");
  const [formEra, setFormEra] = useState("Romantic");
  const [formInstrument, setFormInstrument] = useState("Solo Piano");
  const [formDifficulty, setFormDifficulty] = useState<Difficulty>("Intermediate");
  const [formKey, setFormKey] = useState("C Major");
  const [formBpm, setFormBpm] = useState("76");
  const [formPages, setFormPages] = useState("8");
  const [formPrice, setFormPrice] = useState("65000");
  const [formDescription, setFormDescription] = useState("");
  const [formEditionNotes, setFormEditionNotes] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string>("");
  const [pdfFileSize, setPdfFileSize] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [previousAiCopy, setPreviousAiCopy] = useState<{
    description: string;
    editionNotes: string;
  } | null>(null);
  const pdfInputRef = React.useRef<HTMLInputElement>(null);

  const formatBytes = (bytes: number) =>
    bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scores.filter((s) => {
      if (instrumentFilter !== "All" && s.instrument !== instrumentFilter) return false;
      if (q && !`${s.catalogNo} ${s.title} ${s.composer}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [scores, query, instrumentFilter]);

  function openCreate() {
    setEditingScore(null);
    setFormTitle("");
    setFormComposer("");
    setFormArranger("");
    setFormEra("");
    setFormInstrument("Solo Piano");
    setFormDifficulty("Intermediate");
    setFormKey("");
    setFormBpm("");
    setFormPages("");
    setFormPrice("0");
    setFormDescription("");
    setFormEditionNotes("");
    setPdfFile(null);
    setPdfFileName("");
    setPdfFileSize("");
    setSaveError(null);
    setAiError(null);
    setPreviousAiCopy(null);
    setMode("edit");
  }

  function openEdit(score: ScoreEdition) {
    setEditingScore(score);
    setFormTitle(score.title);
    setFormComposer(score.composer);
    setFormArranger(score.arranger);
    setFormEra(score.era);
    setFormInstrument(score.instrument);
    setFormDifficulty(score.difficulty);
    setFormKey(score.keySignature);
    setFormBpm(String(score.tempoBpm));
    setFormPages(String(score.pages));
    setFormPrice(String(score.priceIdr));
    setFormDescription(score.description);
    setFormEditionNotes(score.editionNotes);
    setPdfFile(null);
    setPdfFileName(score.pdfFileName ?? `${score.catalogNo}.pdf`);
    setPdfFileSize("");
    setSaveError(null);
    setAiError(null);
    setPreviousAiCopy(null);
    setMode("edit");
  }

  async function handleSaveScore(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    const parsedPrice = parseInt(formPrice, 10);
    const priceIdr = Number.isNaN(parsedPrice) ? 0 : Math.max(0, parsedPrice);
    const tempoBpm = Math.max(30, parseInt(formBpm, 10) || 76);
    const pages = Math.max(1, parseInt(formPages, 10) || 8);

    setSaving(true);
    try {
      if (editingScore) {
        await updateScore(editingScore.id, {
          title: formTitle.trim() || editingScore.title,
          composer: formComposer.trim() || editingScore.composer,
          arranger: formArranger.trim() || editingScore.arranger,
          era: formEra.trim() || editingScore.era,
          instrument: formInstrument,
          difficulty: formDifficulty,
          keySignature: formKey.trim() || editingScore.keySignature,
          tempoBpm,
          pages,
          priceIdr,
          description: formDescription.trim() || editingScore.description,
          editionNotes: formEditionNotes.trim() || editingScore.editionNotes,
        });
      } else {
        if (!formTitle.trim() || !formComposer.trim()) {
          setSaveError("Score Title and Composer are required.");
          setSaving(false);
          return;
        }
        if (!pdfFile) {
          setSaveError("Master PDF file is required to publish a new score.");
          setSaving(false);
          return;
        }
        await createScore({
          title: formTitle.trim(),
          composer: formComposer.trim(),
          arranger: formArranger.trim(),
          era: formEra.trim(),
          instrument: formInstrument,
          difficulty: formDifficulty,
          keySignature: formKey.trim() || "C Major",
          tempoBpm,
          pages,
          priceIdr,
          description: formDescription.trim(),
          editionNotes: formEditionNotes.trim(),
          pdfFile,
        });
      }
      setMode("list");
      toast.success(editingScore ? "Score updated" : "Score published");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save score";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  const canDraftWithAi = formTitle.trim().length > 0 && formComposer.trim().length > 0;

  async function handleDraftWithAi() {
    if (!canDraftWithAi) {
      setAiError("Enter Score Title and Composer first to generate description and commentary.");
      return;
    }

    const parsedTempo = parseInt(formBpm, 10);
    const parsedPages = parseInt(formPages, 10);

    setAiDrafting(true);
    setAiError(null);
    try {
      const res = await apiFetch("/api/admin/ai/draft-score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formTitle.trim(),
          composer: formComposer.trim(),
          ...(formArranger.trim() ? { arranger: formArranger.trim() } : {}),
          ...(formEra.trim() ? { era: formEra.trim() } : {}),
          instrument: formInstrument,
          difficulty: formDifficulty,
          ...(formKey.trim() ? { keySignature: formKey.trim() } : {}),
          ...(!Number.isNaN(parsedTempo) && parsedTempo >= 20 && parsedTempo <= 320
            ? { tempoBpm: parsedTempo }
            : {}),
          ...(!Number.isNaN(parsedPages) && parsedPages >= 1 && parsedPages <= 500
            ? { pages: parsedPages }
            : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "AI drafting failed"));
      }
      const data = (await res.json()) as { description: string; editionNotes: string };
      setPreviousAiCopy({
        description: formDescription,
        editionNotes: formEditionNotes,
      });
      setFormDescription(data.description);
      setFormEditionNotes(data.editionNotes);
      toast.success("AI description & commentary inserted");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "AI drafting failed";
      setAiError(msg);
      toast.error(msg);
    } finally {
      setAiDrafting(false);
    }
  }

  function handleUndoAiDraft() {
    if (!previousAiCopy) return;
    setFormDescription(previousAiCopy.description);
    setFormEditionNotes(previousAiCopy.editionNotes);
    setPreviousAiCopy(null);
    toast.info("Restored previous description & commentary");
  }

  const livePreviewScore: ScoreEdition = {
    ...(editingScore ?? scores[0]),
    title: formTitle.trim() || "Untitled Score",
    composer: formComposer.trim() || "Composer Name",
    tempoBpm: Math.max(30, parseInt(formBpm, 10) || 76),
    pages: Math.max(1, parseInt(formPages, 10) || 8),
    catalogNo: editingScore?.catalogNo ?? "SL-NEW",
  };

  if (mode === "edit") {
    return (
      <form onSubmit={handleSaveScore} className="space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMode("list")}
              className="h-8"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Scores</span>
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  {editingScore ? editingScore.title : "New Score"}
                </h2>
                <Badge variant="secondary" className="text-[11px] tabular-nums">
                  {editingScore ? editingScore.catalogNo : "Draft"}
                </Badge>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setMode("list")} disabled={saving}>
              Discard
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving..." : editingScore ? "Save Changes" : "Publish Score"}
            </Button>
          </div>
        </div>
        {saveError && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {saveError}
          </p>
        )}

        {/* Asymmetric Two-Column Editor (Shopify / Medusa / Payload pattern) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Primary Column (8 cols) */}
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-base">General Details</CardTitle>
                <CardDescription className="text-xs">
                  Enter score metadata manually, then optionally draft editorial copy with AI
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ed-title" className="text-xs">
                    Score Title <span className="text-destructive" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="ed-title"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g., Arabesque No. 1 in E Major"
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ed-composer" className="text-xs">
                      Composer <span className="text-destructive" aria-hidden="true">*</span>
                    </Label>
                    <Input
                      id="ed-composer"
                      required
                      value={formComposer}
                      onChange={(e) => setFormComposer(e.target.value)}
                      placeholder="Claude Debussy"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ed-arranger" className="text-xs">
                      Arranger / Edition <span className="text-muted-foreground font-normal">(optional)</span>
                    </Label>
                    <Input
                      id="ed-arranger"
                      value={formArranger}
                      onChange={(e) => setFormArranger(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ed-era" className="text-xs">
                      Era / Style
                    </Label>
                    <Input
                      id="ed-era"
                      value={formEra}
                      onChange={(e) => setFormEra(e.target.value)}
                    />
                  </div>
                </div>
                <Separator />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Editorial Copy</p>
                    <p className="text-[11px] text-muted-foreground">
                      AI generates only Storefront Description and Critical Edition Commentary using
                      the metadata you enter.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {previousAiCopy && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleUndoAiDraft}
                        disabled={aiDrafting}
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        <span>Undo AI draft</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canDraftWithAi || aiDrafting}
                      onClick={handleDraftWithAi}
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                      <span>{aiDrafting ? "Drafting..." : "Write with AI"}</span>
                    </Button>
                  </div>
                </div>

                {!canDraftWithAi && (
                  <p className="text-[11px] text-muted-foreground">
                    Enter Score Title and Composer first to enable Write with AI.
                  </p>
                )}
                {aiError && (
                  <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {aiError}
                  </p>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="ed-desc" className="text-xs">
                    Storefront Description
                  </Label>
                  <Textarea
                    id="ed-desc"
                    rows={3}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ed-notes" className="text-xs">
                    Critical Edition Commentary
                  </Label>
                  <Textarea
                    id="ed-notes"
                    rows={2}
                    value={formEditionNotes}
                    onChange={(e) => setFormEditionNotes(e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-base">Musical Attributes</CardTitle>
                <CardDescription className="text-xs">
                  Classification and notation specs shown in the catalog and score viewer
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Instrument</Label>
                    <Select value={formInstrument} onValueChange={setFormInstrument}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Solo Piano">Solo Piano</SelectItem>
                        <SelectItem value="String Quartet">String Quartet</SelectItem>
                        <SelectItem value="Classical Guitar">Classical Guitar</SelectItem>
                        <SelectItem value="Jazz Piano">Jazz Piano</SelectItem>
                        <SelectItem value="Violin & Piano">Violin & Piano</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Difficulty</Label>
                    <Select
                      value={formDifficulty}
                      onValueChange={(v) => setFormDifficulty(v as Difficulty)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Beginner">Beginner</SelectItem>
                        <SelectItem value="Intermediate">Intermediate</SelectItem>
                        <SelectItem value="Advanced">Advanced</SelectItem>
                        <SelectItem value="Concert">Concert</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ed-key" className="text-xs">
                      Key Signature
                    </Label>
                    <Input
                      id="ed-key"
                      value={formKey}
                      onChange={(e) => setFormKey(e.target.value)}
                      placeholder="e.g. D-flat Major"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ed-bpm" className="text-xs">
                      Tempo
                    </Label>
                    <div className="relative">
                      <Input
                        id="ed-bpm"
                        type="number"
                        value={formBpm}
                        onChange={(e) => setFormBpm(e.target.value)}
                        className="pr-12 tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        BPM
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ed-pages" className="text-xs">
                      Total Pages
                    </Label>
                    <div className="relative">
                      <Input
                        id="ed-pages"
                        type="number"
                        value={formPages}
                        onChange={(e) => setFormPages(e.target.value)}
                        className="pr-14 tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        pages
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-base">Digital Score PDF Asset</CardTitle>
                <CardDescription className="text-xs">
                  Upload the printable master PDF score stored privately for paid delivery
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Master PDF Upload */}
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setPdfFile(file);
                      setPdfFileName(file.name);
                      setPdfFileSize(formatBytes(file.size));
                    }
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Lock className="h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {pdfFileName ? `${pdfFileName}${pdfFileSize ? ` (${pdfFileSize})` : ""}` : "No Master PDF uploaded"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Delivered to customers automatically after payment
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {pdfFileName && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setPdfFile(null);
                          setPdfFileName("");
                          setPdfFileSize("");
                        }}
                        aria-label="Remove PDF"
                        className="h-8 w-8 text-muted-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => pdfInputRef.current?.click()}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{pdfFileName ? "Replace PDF" : "Upload PDF"}</span>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Secondary Rail (4 cols) */}
          <div className="space-y-6 lg:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Pricing</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ed-price" className="text-xs">
                    Price
                  </Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      id="ed-price"
                      type="number"
                      required
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value)}
                      className="pl-9 tabular-nums"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  One-time digital score price in IDR.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Live Sheet Preview</CardTitle>
              </CardHeader>
              <CardContent className="bg-muted/50 p-4">
                <ScoreSheetPlate score={livePreviewScore} pageNumber={1} compact />
              </CardContent>
            </Card>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search catalog #, title, composer..."
              className="bg-card pl-9 text-xs"
            />
          </div>
          <Select value={instrumentFilter} onValueChange={setInstrumentFilter}>
            <SelectTrigger className="w-full bg-card text-xs sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Instruments</SelectItem>
              <SelectItem value="Solo Piano">Solo Piano</SelectItem>
              <SelectItem value="String Quartet">String Quartet</SelectItem>
              <SelectItem value="Classical Guitar">Classical Guitar</SelectItem>
              <SelectItem value="Jazz Piano">Jazz Piano</SelectItem>
              <SelectItem value="Violin & Piano">Violin & Piano</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          <span>Add Score</span>
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="divide-y divide-border md:hidden">
          {filtered.map((s) => (
            <div key={s.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-primary tabular-nums">{s.catalogNo}</p>
                  <p className="truncate text-xs font-semibold text-foreground">{s.title}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {s.composer} · {s.instrument} ({s.difficulty})
                  </p>
                </div>
                <span className="shrink-0 text-xs font-semibold text-foreground tabular-nums">
                  {formatIdr(s.priceIdr)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                  <span>{s.keySignature}</span>
                  <span>·</span>
                  <span>{s.pages}p</span>
                  <Badge variant="secondary" className="text-[10px] font-normal">
                    <CheckCircle2 className="mr-1 h-2.5 w-2.5 text-primary" />
                    PDF
                  </Badge>
                </div>
                <div className="inline-flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openEdit(s)}
                    aria-label={`Edit ${s.title}`}
                    className="h-8 w-8"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteScore(s.id)}
                    aria-label={`Delete ${s.title}`}
                    className="h-8 w-8 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="hidden md:block">
          <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Catalog</TableHead>
              <TableHead>Title & Composer</TableHead>
              <TableHead>Key / BPM</TableHead>
              <TableHead>Pages</TableHead>
              <TableHead>Price</TableHead>
              <TableHead>Asset</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="text-xs font-semibold text-primary tabular-nums">
                  {s.catalogNo}
                </TableCell>
                <TableCell>
                  <p className="text-xs font-medium text-foreground">{s.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {s.composer}, {s.instrument} ({s.difficulty})
                  </p>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground tabular-nums">
                  {s.keySignature}, {s.tempoBpm}
                </TableCell>
                <TableCell className="text-xs tabular-nums">{s.pages}</TableCell>
                <TableCell className="text-xs font-semibold tabular-nums">
                  {formatIdr(s.priceIdr)}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      <CheckCircle2 className="mr-1 h-3 w-3 text-primary" />
                      PDF
                    </Badge>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(s)}
                      aria-label={`Edit ${s.title}`}
                      className="h-8 w-8"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteScore(s.id)}
                      aria-label={`Delete ${s.title}`}
                      className="h-8 w-8 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
      </Card>
    </div>
  );
}
