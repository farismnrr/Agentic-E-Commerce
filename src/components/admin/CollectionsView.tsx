"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Pencil, Trash2, Search, ArrowLeft, Upload } from "lucide-react";
import { useStore, type CollectionItem } from "@/context/StoreContext";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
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

const COVER_PRESETS = [
  { label: "Conservatory Piano (Prussian Blue)", value: "/images/cover-piano-nocturne.webp" },
  { label: "Chamber & Violin Still Life", value: "/images/cover-string-quartet.webp" },
  { label: "Classical Guitar Macro", value: "/images/cover-classical-guitar.webp" },
  { label: "Jazz Ensemble Studio", value: "/images/cover-jazz-ensemble.webp" },
];

export function CollectionsView() {
  const {
    collections,
    scores,
    createCollection,
    updateCollection,
    deleteCollection,
  } = useStore();

  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"list" | "edit">("list");
  const [editing, setEditing] = useState<CollectionItem | null>(null);

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [image, setImage] = useState(COVER_PRESETS[0].value);
  const [featuredOnHome, setFeaturedOnHome] = useState(true);
  const [span, setSpan] = useState<"md:col-span-2" | "md:col-span-1">("md:col-span-1");
  const [selectedScoreIds, setSelectedScoreIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const selectedScoreIdSet = useMemo(() => new Set(selectedScoreIds), [selectedScoreIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return collections.filter((c) =>
      !q ? true : `${c.title} ${c.slug} ${c.subtitle}`.toLowerCase().includes(q)
    );
  }, [collections, query]);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setSlug("");
    setSubtitle("");
    setImage(COVER_PRESETS[0].value);
    setFeaturedOnHome(true);
    setSpan("md:col-span-1");
    setSelectedScoreIds([]);
    setMode("edit");
  };

  const openEdit = (col: CollectionItem) => {
    setEditing(col);
    setTitle(col.title);
    setSlug(col.slug);
    setSubtitle(col.subtitle);
    setImage(col.imageUrl);
    setFeaturedOnHome(col.featuredOnHome);
    setSpan(col.span);
    setSelectedScoreIds(col.scoreIds);
    setSaveError(null);
    setMode("edit");
  };

  const toggleScoreSelection = (id: string) => {
    setSelectedScoreIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaving(true);
    const finalSlug =
      slug.trim() ||
      title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

    try {
      if (editing) {
        await updateCollection(editing.id, {
          title: title.trim() || editing.title,
          subtitle: subtitle.trim() || editing.subtitle,
          imageUrl: image,
          featuredOnHome,
          span,
          scoreIds: selectedScoreIds,
        });
      } else {
        await createCollection({
          title: title.trim() || "New Collection",
          slug: finalSlug || `collection-${Date.now()}`,
          subtitle: subtitle.trim() || "Featured digital sheet music collection",
          imageUrl: image,
          featuredOnHome,
          span,
          scoreIds: selectedScoreIds,
        });
      }
      setMode("list");
      toast.success(editing ? "Collection updated" : "Collection created");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save collection";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (mode === "edit") {
    return (
      <form onSubmit={handleSave} className="space-y-6">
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
              <span>Collections</span>
            </Button>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                {editing ? editing.title : "New Collection"}
              </h2>
              <Badge variant="secondary" className="text-[11px]">
                {featuredOnHome ? "Featured" : "Hidden"}
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setMode("list")} disabled={saving}>
              Discard
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Collection" : "Create Collection"}
            </Button>
          </div>
        </div>
        {saveError && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {saveError}
          </p>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Primary Column */}
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-base">Collection Details</CardTitle>
                <CardDescription className="text-xs">
                  Name, URL slug, and editorial description displayed on the storefront
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="col-title" className="text-xs">
                      Collection Title <span className="text-destructive" aria-hidden="true">*</span>
                    </Label>
                    <Input
                      id="col-title"
                      required
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (!editing) {
                          setSlug(
                            e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, "-")
                              .replace(/(^-|-$)/g, "")
                          );
                        }
                      }}
                      placeholder="Romantic Piano Nocturnes"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="col-slug" className="text-xs">
                      URL Slug
                    </Label>
                    <Input
                      id="col-slug"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="romantic-piano-nocturnes"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="col-sub" className="text-xs">
                    Editorial Subtitle
                  </Label>
                  <Textarea
                    id="col-sub"
                    rows={2}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Short description shown on the collection card"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Assigned Scores</CardTitle>
                    <CardDescription className="text-xs">
                      Select which scores belong to this collection ({selectedScoreIds.length} selected)
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {scores.map((score) => {
                  const checked = selectedScoreIdSet.has(score.id);
                  return (
                    <label
                      key={score.id}
                      className="flex cursor-pointer items-center justify-between rounded-xl bg-muted px-3.5 py-2.5 transition-colors hover:bg-secondary/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleScoreSelection(score.id)}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {score.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {score.catalogNo}, {score.composer}, {score.instrument}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {score.difficulty}
                      </Badge>
                    </label>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {/* Right Secondary Rail */}
          <div className="space-y-6 lg:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Visibility & Layout</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-foreground">Show on Homepage</p>
                    <p className="text-[11px] text-muted-foreground">Feature on homepage</p>
                  </div>
                  <Switch checked={featuredOnHome} onCheckedChange={setFeaturedOnHome} />
                </div>

                <Separator />

                <div className="space-y-1.5">
                  <Label className="text-xs">Homepage Card Width</Label>
                  <Select
                    value={span}
                    onValueChange={(v) => setSpan(v as "md:col-span-2" | "md:col-span-1")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="md:col-span-2">Wide (2 columns)</SelectItem>
                      <SelectItem value="md:col-span-1">Compact (1 column)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Cover Artwork</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Cover Presets</Label>
                  <Select value={image} onValueChange={setImage}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COVER_PRESETS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
                      const nextUrl = URL.createObjectURL(file);
                      objectUrlRef.current = nextUrl;
                      setImage(nextUrl);
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Custom Cover</span>
                </Button>

                <div className="relative overflow-hidden rounded-xl">
                  <img
                    src={image}
                    alt={title || "Collection cover preview"}
                    loading="lazy"
                    decoding="async"
                    className="h-36 w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <p className="text-[10px] text-white/75 tabular-nums">
                      {selectedScoreIds.length} scores
                    </p>
                    <p className="truncate text-sm font-semibold">{title || "Collection Title"}</p>
                  </div>
                </div>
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
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search collections..."
            className="bg-card pl-9 text-xs"
          />
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          <span>Add Collection</span>
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="divide-y divide-border md:hidden">
          {filtered.map((col) => {
            const count = col.scoreIds.length;
            return (
              <div key={col.id} className="space-y-2.5 p-4">
                <div className="flex items-center gap-3">
                  <img
                    src={col.imageUrl}
                    alt={col.title}
                    loading="lazy"
                    decoding="async"
                    className="h-10 w-10 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{col.title}</p>
                    <p className="truncate text-[11px] text-muted-foreground">/{col.slug}</p>
                  </div>
                  <Badge variant="secondary" className="shrink-0 text-[11px] tabular-nums">
                    {count} scores
                  </Badge>
                </div>
                <p className="line-clamp-2 text-[11px] text-muted-foreground">{col.subtitle}</p>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <Switch
                      checked={col.featuredOnHome}
                      onCheckedChange={() =>
                        updateCollection(col.id, { featuredOnHome: !col.featuredOnHome })
                      }
                      aria-label={`Toggle homepage visibility for ${col.title}`}
                    />
                    <span>Homepage</span>
                  </div>
                  <div className="inline-flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(col)}
                      aria-label={`Edit ${col.title}`}
                      className="h-8 w-8"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteCollection(col.id)}
                      aria-label={`Delete ${col.title}`}
                      className="h-8 w-8 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="hidden md:block">
          <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Collection</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Scores</TableHead>
              <TableHead>Homepage</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((col) => {
              const count = col.scoreIds.length;
              return (
                <TableRow key={col.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <img
                        src={col.imageUrl}
                        alt={col.title}
                        loading="lazy"
                        decoding="async"
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">{col.title}</p>
                        <p className="truncate text-[11px] text-muted-foreground max-w-md">
                          {col.subtitle}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">/{col.slug}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="text-[11px] tabular-nums">
                      {count} scores
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={col.featuredOnHome}
                      onCheckedChange={() =>
                        updateCollection(col.id, { featuredOnHome: !col.featuredOnHome })
                      }
                      aria-label={`Toggle homepage visibility for ${col.title}`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(col)}
                        aria-label={`Edit ${col.title}`}
                        className="h-8 w-8"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteCollection(col.id)}
                        aria-label={`Delete ${col.title}`}
                        className="h-8 w-8 text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        </div>
      </Card>
    </div>
  );
}
