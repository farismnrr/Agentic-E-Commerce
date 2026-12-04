"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Eye, EyeOff, Lock, Trash2, ExternalLink, CheckCircle2, Copy, Loader2 } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { toast } from "sonner";
import { ChangePasswordCard } from "@/components/ChangePasswordCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ProviderKind = "anthropic" | "openai" | "compatible";
type PlanProgram = "claude" | "chatgpt";

interface ConnectedProvider {
  id: string;
  name: string;
  kind: ProviderKind | "plan";
  badge: string;
  keyHint?: string;
  enabled: boolean;
}

interface SubscriptionPrompt {
  url: string;
  code?: string;
}

function buildPlanProvider(program: PlanProgram): ConnectedProvider {
  return {
    id: `plan:${program}`,
    name: program === "claude" ? "Claude" : "ChatGPT",
    kind: "plan",
    badge: program === "claude" ? "Claude Pro or Max plan" : "ChatGPT Plus or Pro plan",
    enabled: true,
  };
}

function SettingsSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-sm font-medium text-foreground">{title}</h2>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        {action}
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {children}
      </div>
    </section>
  );
}

function SettingsRow({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 space-y-0.5">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="text-[13px] font-medium text-foreground">
            {label}
          </Label>
        ) : (
          <p className="text-[13px] font-medium text-foreground">{label}</p>
        )}
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsView() {
  const { storeSettings, updateStoreSettings } = useStore();
  const [savedToast, setSavedToast] = useState(false);

  const [storeName, setStoreName] = useState(storeSettings.storeName);
  const [supportEmail, setSupportEmail] = useState(storeSettings.supportEmail);
  const [signedUrlMinutes, setSignedUrlMinutes] = useState(String(storeSettings.signedUrlMinutes));
  const [requireAccountCheckout, setRequireAccountCheckout] = useState(
    storeSettings.requireAccountCheckout
  );

  // Midtrans Payments
  const [midtransProd, setMidtransProd] = useState(storeSettings.midtransProduction);
  const [merchantId, setMerchantId] = useState(storeSettings.midtransMerchantId);
  const [channels, setChannels] = useState(storeSettings.channels);

  // Connected Providers (1:1 mirror of agentic-ai-workspace)
  const [providers, setProviders] = useState<ConnectedProvider[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [kind, setKind] = useState<ProviderKind>("anthropic");
  const [viaPlan, setViaPlan] = useState(false);
  const [provName, setProvName] = useState("Anthropic");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);

  // Subscription Sign-In Dialog
  const [signInProgram, setSignInProgram] = useState<PlanProgram | null>(null);
  const [planPrompt, setPlanPrompt] = useState<SubscriptionPrompt | null>(null);
  const [signInLoading, setSignInLoading] = useState(false);
  const [signInSubmitting, setSignInSubmitting] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [claudeCode, setClaudeCode] = useState("");

  // Single Active Model (derived from the single active provider)
  const [availableModels, setAvailableModels] = useState<{ id: string; label: string }[]>([]);
  const [selectedModel, setSelectedModel] = useState(storeSettings.activeAiModel ?? "");
  const [modelsLoading, setModelsLoading] = useState(false);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const savedModelRef = React.useRef<string | null>(storeSettings.activeAiModel ?? null);

  useEffect(() => {
    savedModelRef.current = storeSettings.activeAiModel ?? null;
  }, [storeSettings.activeAiModel]);

  const activeProvider = providers.find((p) => p.enabled) ?? null;
  const activeProviderId = activeProvider?.id ?? null;
  const activeProviderKind = activeProvider?.kind ?? null;

  const planProgram: PlanProgram | undefined =
    kind === "anthropic" ? "claude" : kind === "openai" ? "chatgpt" : undefined;
  const usingPlan = viaPlan && planProgram !== undefined;

  const triggerSaved = () => {
    setSavedToast(true);
    toast.success("Settings saved");
    setTimeout(() => setSavedToast(false), 2500);
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateStoreSettings({
        storeName,
        supportEmail,
        signedUrlMinutes: Math.max(5, parseInt(signedUrlMinutes, 10) || 15),
        requireAccountCheckout,
        midtransProduction: midtransProd,
        midtransMerchantId: merchantId,
        channels,
      });
      triggerSaved();
    } catch (err) {
      setProvidersError(err instanceof Error ? err.message : "Failed to save settings");
    }
  };

  const handleAddKeyProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provName.trim() || !apiKey.trim()) return;
    setProvidersError(null);
    try {
      const res = await fetch("/api/admin/ai/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: provName.trim(),
          kind,
          baseUrl: kind === "compatible" ? baseUrl.trim() || undefined : undefined,
          apiKey: apiKey.trim(),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { detail?: string };
        setProvidersError(body.detail ?? `Failed to add provider (HTTP ${res.status})`);
        return;
      }
      const created = (await res.json()) as {
        id: string;
        name: string;
        kind: ProviderKind;
        badge: string;
        keyHint?: string;
      };
      await updateStoreSettings({ activeAiProvider: created.id });
      setProviders((prev) => [
        ...prev.map((item) => ({ ...item, enabled: false })),
        {
          id: created.id,
          name: created.name,
          kind: created.kind,
          badge: created.badge,
          keyHint: created.keyHint,
          enabled: true,
        },
      ]);
      setApiKey("");
      setBaseUrl("");
      setAddOpen(false);
    } catch (err) {
      setProvidersError(err instanceof Error ? err.message : "Failed to save API provider");
    }
  };

  const refreshPlanProviders = useCallback(async () => {
    try {
      setProvidersError(null);
      const [claudeRes, chatgptRes, dbRes] = await Promise.all([
        fetch("/api/subscriptions/claude", { cache: "no-store" }),
        fetch("/api/subscriptions/chatgpt", { cache: "no-store" }),
        fetch("/api/admin/ai/providers", { cache: "no-store" }),
      ]);
      if (!claudeRes.ok || !chatgptRes.ok) {
        const failed = !claudeRes.ok ? claudeRes : chatgptRes;
        const body = (await failed.json().catch(() => ({}))) as {
          detail?: string;
          error?: string;
        };
        setProvidersError(
          body.detail ?? body.error ?? `Failed to load providers (HTTP ${failed.status})`
        );
        return;
      }

      const claudeData = (await claudeRes.json()) as { connected?: boolean };
      const chatgptData = (await chatgptRes.json()) as { connected?: boolean };
      const dbData = dbRes.ok
        ? ((await dbRes.json()) as {
            providers?: {
              id: string;
              name: string;
              kind: ProviderKind;
              badge: string;
              keyHint?: string;
            }[];
          })
        : { providers: [] };

      setProviders(() => {
        const keyProviders: ConnectedProvider[] = (dbData.providers ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          kind: p.kind,
          badge: p.badge,
          keyHint: p.keyHint,
          enabled: false,
        }));
        const planProviders: ConnectedProvider[] = [];
        if (claudeData.connected) planProviders.push(buildPlanProvider("claude"));
        if (chatgptData.connected) planProviders.push(buildPlanProvider("chatgpt"));

        const merged = [...planProviders, ...keyProviders];
        const targetId = storeSettings.activeAiProvider;
        const hasTarget = targetId && merged.some((p) => p.id === targetId);
        return merged.map((item, idx) => ({
          ...item,
          enabled: hasTarget ? item.id === targetId : idx === 0,
        }));
      });
    } catch (err) {
      setProvidersError(
        err instanceof Error ? err.message : "Network error while checking connected providers."
      );
    }
  }, [storeSettings.activeAiProvider]);

  useEffect(() => {
    void refreshPlanProviders();
  }, [refreshPlanProviders]);

  useEffect(() => {
    if (!activeProviderId || !activeProviderKind) {
      setAvailableModels([]);
      setSelectedModel("");
      setModelsError(null);
      return;
    }

    if (activeProviderKind !== "plan") {
      setModelsError(null);
      const staticModels =
        activeProviderKind === "anthropic"
          ? [
              { id: "claude-sonnet-4-6", label: "Claude Sonnet" },
              { id: "claude-opus-4-6", label: "Claude Opus" },
              { id: "claude-haiku-4-5", label: "Claude Haiku" },
            ]
          : activeProviderKind === "openai"
            ? [
                { id: "gpt-5.4", label: "GPT-5.4" },
                { id: "gpt-5.4-mini", label: "GPT-5.4 Mini" },
              ]
            : [{ id: "default", label: "Default Local Model" }];
      setAvailableModels(staticModels);
      setSelectedModel((prev) => {
        if (prev && staticModels.some((m) => m.id === prev)) return prev;
        const saved = savedModelRef.current;
        if (saved && staticModels.some((m) => m.id === saved)) return saved;
        return staticModels[0]?.id ?? "";
      });
      return;
    }

    let cancelled = false;
    const program: PlanProgram = activeProviderId === "plan:claude" ? "claude" : "chatgpt";
    setModelsLoading(true);
    setModelsError(null);
    fetch(`/api/subscriptions/${program}/models`, { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as {
          models?: { id: string; label: string }[];
          detail?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            body.detail ?? body.error ?? `Failed to load models (HTTP ${res.status})`
          );
        }
        return body.models ?? [];
      })
      .then((models) => {
        if (cancelled) return;
        setAvailableModels(models);
        setSelectedModel((prev) => {
          if (prev && models.some((m) => m.id === prev)) return prev;
          const saved = savedModelRef.current;
          if (saved && models.some((m) => m.id === saved)) return saved;
          return models[0]?.id ?? "";
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setAvailableModels([]);
          setSelectedModel("");
          setModelsError(
            err instanceof Error ? err.message : "Failed to load models from provider."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setModelsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeProviderId, activeProviderKind]);

  useEffect(() => {
    const saved = storeSettings.activeAiModel;
    if (saved && availableModels.some((m) => m.id === saved)) {
      setSelectedModel(saved);
    }
  }, [storeSettings.activeAiModel, availableModels]);

  useEffect(() => {
    if (signInProgram !== "chatgpt" || !planPrompt) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/subscriptions/chatgpt", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { connected?: boolean };
        if (data.connected) {
          await refreshPlanProviders();
          setSignInProgram(null);
          setPlanPrompt(null);
          setSignInError(null);
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [signInProgram, planPrompt, refreshPlanProviders]);

  const startPlanSignIn = async (program: PlanProgram) => {
    setSignInProgram(program);
    setPlanPrompt(null);
    setSignInError(null);
    setClaudeCode("");
    setSignInLoading(true);
    try {
      const res = await fetch(`/api/subscriptions/${program}/start`, { method: "POST" });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setSignInError(
          err.error === "unavailable"
            ? "The sign-in CLI is unavailable right now."
            : "Could not start sign-in. Please try again."
        );
        return;
      }
      const prompt = (await res.json()) as SubscriptionPrompt;
      setPlanPrompt(prompt);
    } catch {
      setSignInError("Network error while starting sign-in.");
    } finally {
      setSignInLoading(false);
    }
  };

  const handleCompletePlanSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signInProgram) return;

    if (signInProgram === "chatgpt") {
      await refreshPlanProviders();
      setSignInProgram(null);
      setPlanPrompt(null);
      return;
    }

    setSignInError(null);
    setSignInSubmitting(true);
    try {
      const res = await fetch("/api/subscriptions/claude/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: claudeCode }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setSignInError(
          err.error === "bad_code"
            ? "That code does not look right. Please paste the full code from Claude."
            : err.error === "no_sign_in"
              ? "Sign-in session expired. Please close and try again."
              : "Verification failed. Please check the code and try again."
        );
        return;
      }
      await refreshPlanProviders();
      setClaudeCode("");
      setPlanPrompt(null);
      setSignInProgram(null);
    } catch {
      setSignInError("Network error while verifying code.");
    } finally {
      setSignInSubmitting(false);
    }
  };

  const handleRemoveProvider = async (p: ConnectedProvider) => {
    setProvidersError(null);
    if (p.kind === "plan") {
      const program: PlanProgram = p.id === "plan:claude" ? "claude" : "chatgpt";
      try {
        const res = await fetch(`/api/subscriptions/${program}`, { method: "DELETE" });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { detail?: string; error?: string };
          setProvidersError(
            body.detail ?? body.error ?? `Failed to disconnect ${p.name} (HTTP ${res.status})`
          );
          return;
        }
      } catch (err) {
        setProvidersError(
          err instanceof Error ? err.message : `Failed to disconnect ${p.name}.`
        );
        return;
      }
    } else {
      try {
        const res = await fetch(`/api/admin/ai/providers/${p.id}`, { method: "DELETE" });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { detail?: string };
          setProvidersError(body.detail ?? `Failed to remove ${p.name} (HTTP ${res.status})`);
          return;
        }
      } catch (err) {
        setProvidersError(err instanceof Error ? err.message : `Failed to remove ${p.name}.`);
        return;
      }
    }
    if (p.enabled) {
      void updateStoreSettings({ activeAiProvider: null, activeAiModel: null });
    }
    setProviders((prev) => prev.filter((item) => item.id !== p.id));
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Settings</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Manage your store details, payment options, and AI assistant.
          </p>
        </div>

        {savedToast && (
          <div className="inline-flex items-center gap-2 rounded-full bg-secondary px-3.5 py-1.5 text-xs font-medium text-primary">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Settings saved</span>
          </div>
        )}
      </div>

      <Tabs defaultValue="general" className="space-y-6">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="ai">AI Models</TabsTrigger>
        </TabsList>

        {/* 1. GENERAL */}
        <TabsContent value="general" className="space-y-6">
          <form onSubmit={handleSaveGeneral} className="space-y-6">
            <SettingsSection title="Store Identity">
              <SettingsRow
                label="Store name"
                description="Displayed on receipts, emails, and storefront."
                htmlFor="st-name"
              >
                <Input
                  id="st-name"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="h-8 w-full text-xs sm:w-56"
                />
              </SettingsRow>

              <SettingsRow
                label="Support email"
                description="Customer inquiries and order notifications."
                htmlFor="st-email"
              >
                <Input
                  id="st-email"
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="h-8 w-full text-xs sm:w-56"
                />
              </SettingsRow>
            </SettingsSection>

            <SettingsSection title="Delivery & Checkout">
              <SettingsRow
                label="Download link expiry"
                description="Minutes before customer download links expire."
                htmlFor="st-expiry"
              >
                <div className="relative w-full sm:w-32">
                  <Input
                    id="st-expiry"
                    type="number"
                    value={signedUrlMinutes}
                    onChange={(e) => setSignedUrlMinutes(e.target.value)}
                    className="h-8 pr-11 text-xs tabular-nums"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    min
                  </span>
                </div>
              </SettingsRow>

              <SettingsRow
                label="Require account at checkout"
                description="Guests can add to cart, but must sign in to pay."
              >
                <Switch
                  checked={requireAccountCheckout}
                  onCheckedChange={setRequireAccountCheckout}
                  aria-label="Require account at checkout"
                />
              </SettingsRow>
            </SettingsSection>

            <div className="flex justify-end">
              <Button type="submit" size="sm">
                Save changes
              </Button>
            </div>
          </form>

          <ChangePasswordCard />
        </TabsContent>

        {/* 2. PAYMENTS */}
        <TabsContent value="payments" className="space-y-6">
          <SettingsSection
            title="Midtrans Snap"
            action={
              <Badge variant={midtransProd ? "default" : "secondary"} className="text-[11px]">
                {midtransProd ? "Production" : "Sandbox"}
              </Badge>
            }
          >
            <SettingsRow
              label="Live payments"
              description="Accept real customer payments instead of test transactions."
            >
              <Switch
                checked={midtransProd}
                onCheckedChange={setMidtransProd}
                aria-label="Live payments"
              />
            </SettingsRow>

            <SettingsRow
              label="Merchant ID"
              description="Your Midtrans account identifier."
              htmlFor="mt-merchant"
            >
              <Input
                id="mt-merchant"
                value={merchantId}
                onChange={(e) => setMerchantId(e.target.value)}
                className="h-8 w-full text-xs tabular-nums sm:w-56"
              />
            </SettingsRow>

            <SettingsRow
              label="Payment notification URL"
              description="Copy this address into your Midtrans Dashboard settings."
            >
              <div className="flex items-center gap-1.5">
                <Input
                  readOnly
                  value="https://solstave.com/api/midtrans/notification"
                  className="h-8 w-full text-xs sm:w-56"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      "https://solstave.com/api/midtrans/notification"
                    );
                    triggerSaved();
                  }}
                  aria-label="Copy payment notification URL"
                  className="h-8 w-8 shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Checkout Channels">
            {[
              { key: "qris", label: "QRIS", desc: "Instant QR settlement" },
              { key: "bca", label: "BCA Virtual Account", desc: "Automated bank transfer" },
              { key: "gopay", label: "GoPay", desc: "E-wallet 1-tap approval" },
              { key: "card", label: "Credit & Debit Card", desc: "Visa, Mastercard, JCB" },
            ].map((ch) => (
              <SettingsRow key={ch.key} label={ch.label} description={ch.desc}>
                <Switch
                  checked={channels[ch.key as keyof typeof channels]}
                  onCheckedChange={(v) =>
                    setChannels((prev) => ({ ...prev, [ch.key]: v }))
                  }
                  aria-label={ch.label}
                />
              </SettingsRow>
            ))}
          </SettingsSection>

          <div className="flex justify-end">
            <Button size="sm" onClick={handleSaveGeneral}>
              Save changes
            </Button>
          </div>
        </TabsContent>

        {/* 3. AI MODELS */}
        <TabsContent value="ai" className="space-y-6">
          <SettingsSection
            title="Connected providers"
            description="Connect your Claude or ChatGPT plan, or add an API key."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setKind("anthropic");
                  setProvName("Anthropic");
                  setViaPlan(false);
                  setAddOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add provider</span>
              </Button>
            }
          >
            {providersError && (
              <p className="bg-destructive/10 px-4 py-3 text-xs text-destructive">
                {providersError}
              </p>
            )}
            {providers.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                No providers connected yet. Click Add provider to connect Claude, ChatGPT, or an
                API key.
              </p>
            ) : (
              providers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-4 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-medium text-foreground">{p.name}</p>
                      <Badge variant="outline" className="text-[10px] font-normal">
                        {p.badge}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {p.kind === "plan"
                        ? "Signed in. The AI can use your plan."
                        : `Key ${p.keyHint ?? "verified"}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Switch
                      checked={p.enabled}
                      onCheckedChange={(checked) => {
                        setProviders((prev) =>
                          prev.map((item) => ({
                            ...item,
                            enabled: checked ? item.id === p.id : false,
                          }))
                        );
                        void updateStoreSettings({ activeAiProvider: checked ? p.id : null });
                      }}
                      aria-label={`Toggle ${p.name}`}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleRemoveProvider(p)}
                      aria-label={`Remove ${p.name}`}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </SettingsSection>

          <SettingsSection
            title="Assistant model"
            description="Choose the model used by your store assistant."
          >
            {modelsError && (
              <p className="bg-destructive/10 px-4 py-3 text-xs text-destructive">
                {modelsError}
              </p>
            )}
            {!activeProvider ? (
              <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                Enable a connected provider above to select a model.
              </p>
            ) : (
              <>
                <SettingsRow
                  label="Active model"
                  description={`Models available from ${activeProvider.name}.`}
                >
                  <Select
                    value={selectedModel || storeSettings.activeAiModel || ""}
                    onValueChange={async (val) => {
                      const prev = selectedModel;
                      setSelectedModel(val);
                      setModelsError(null);
                      try {
                        await updateStoreSettings({ activeAiModel: val });
                        toast.success("Active model updated");
                      } catch (err) {
                        setSelectedModel(prev);
                        const msg =
                          err instanceof Error ? err.message : "Failed to save active model";
                        setModelsError(msg);
                        toast.error(msg);
                      }
                    }}
                    disabled={modelsLoading || availableModels.length === 0}
                  >
                    <SelectTrigger className="h-8 w-full text-xs sm:w-56">
                      <SelectValue
                        placeholder={modelsLoading ? "Loading models..." : "Select a model"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {availableModels.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SettingsRow>

                <SettingsRow
                  label="Reasoning effort"
                  description="Automatically adjusts thinking depth based on each request."
                >
                  <Badge variant="secondary" className="text-[11px] font-medium">
                    Auto
                  </Badge>
                </SettingsRow>
              </>
            )}
          </SettingsSection>

          {/* Add Provider Dialog */}
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Add provider</DialogTitle>
                <DialogDescription>
                  Connect via your own subscription plan or an API key.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleAddKeyProvider} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Provider</Label>
                  <Select
                    value={kind}
                    onValueChange={(v) => {
                      const nextKind = v as ProviderKind;
                      setKind(nextKind);
                      setViaPlan(false);
                      setProvName(
                        nextKind === "anthropic"
                          ? "Anthropic"
                          : nextKind === "openai"
                            ? "OpenAI"
                            : "Local Gateway"
                      );
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="anthropic">Anthropic</SelectItem>
                      <SelectItem value="openai">OpenAI</SelectItem>
                      <SelectItem value="compatible">Local OpenAI-compatible API</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {planProgram && (
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={!viaPlan ? "default" : "ghost"}
                      onClick={() => setViaPlan(false)}
                      className="h-8 text-xs"
                    >
                      API key
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={viaPlan ? "default" : "ghost"}
                      onClick={() => setViaPlan(true)}
                      className="h-8 text-xs"
                    >
                      Your plan
                    </Button>
                  </div>
                )}

                {usingPlan && planProgram ? (
                  <div className="space-y-2 rounded-xl bg-muted p-4">
                    <p className="text-xs font-semibold text-foreground">
                      {planProgram === "claude"
                        ? "Claude Pro or Max plan"
                        : "ChatGPT Plus or Pro plan"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Sign in on the provider’s site. We never see your password.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="prov-name" className="text-xs">
                        Name
                      </Label>
                      <Input
                        id="prov-name"
                        required
                        maxLength={60}
                        value={provName}
                        onChange={(e) => setProvName(e.target.value)}
                      />
                    </div>
                    {kind === "compatible" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="prov-url" className="text-xs">
                          Address
                        </Label>
                        <Input
                          id="prov-url"
                          required
                          placeholder="http://localhost:11434/v1"
                          value={baseUrl}
                          onChange={(e) => setBaseUrl(e.target.value)}
                        />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label htmlFor="prov-key" className="text-xs">
                        API key
                      </Label>
                      <div className="relative">
                        <Input
                          id="prov-key"
                          required
                          type={showKey ? "text" : "password"}
                          value={apiKey}
                          onChange={(e) => setApiKey(e.target.value)}
                          className="pr-10"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setShowKey((s) => !s)}
                          aria-label={showKey ? "Hide key" : "Show key"}
                          className="absolute right-1 top-1 h-7 w-7"
                        >
                          {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>Your key is verified, encrypted and never shown again.</span>
                    </p>
                  </div>
                )}

                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
                    Cancel
                  </Button>
                  {usingPlan && planProgram ? (
                    <Button
                      type="button"
                      onClick={() => {
                        setAddOpen(false);
                        void startPlanSignIn(planProgram);
                      }}
                    >
                      Sign in with {planProgram === "claude" ? "Claude" : "ChatGPT"}
                    </Button>
                  ) : (
                    <Button type="submit" disabled={!provName.trim() || !apiKey.trim()}>
                      Save and verify
                    </Button>
                  )}
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Subscription Sign-In Dialog */}
          <Dialog
            open={!!signInProgram}
            onOpenChange={(open) => {
              if (!open) {
                setSignInProgram(null);
                setPlanPrompt(null);
                setSignInError(null);
              }
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  Sign in to {signInProgram === "claude" ? "Claude" : "ChatGPT"}
                </DialogTitle>
                <DialogDescription>
                  Authenticate directly with your subscription account.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCompletePlanSignIn} className="space-y-4">
                {signInLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Starting sign-in session...</span>
                  </div>
                ) : signInError && !planPrompt ? (
                  <div className="rounded-xl bg-destructive/10 p-4 text-xs text-destructive">
                    {signInError}
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="space-y-2">
                      <p className="text-foreground">
                        1.{" "}
                        {signInProgram === "claude"
                          ? "Open Claude and sign in. It shows you a code when you are done."
                          : "Open ChatGPT and sign in."}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        asChild={Boolean(planPrompt?.url)}
                        disabled={!planPrompt?.url}
                      >
                        {planPrompt?.url ? (
                          <a href={planPrompt.url} target="_blank" rel="noreferrer noopener">
                            <span>Open {signInProgram === "claude" ? "Claude" : "ChatGPT"}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span>Waiting for sign-in link...</span>
                        )}
                      </Button>
                    </div>

                    <Separator />

                    <div className="space-y-2">
                      <p className="text-foreground">
                        2.{" "}
                        {signInProgram === "claude"
                          ? "Paste that code here."
                          : "Type this code on that page. This window updates when you are done."}
                      </p>
                      {signInProgram === "chatgpt" ? (
                        <div className="rounded-xl bg-muted px-4 py-3 text-center text-lg font-semibold tracking-widest text-foreground select-all">
                          {planPrompt?.code ?? "------"}
                        </div>
                      ) : (
                        <Input
                          required
                          placeholder="Paste authorization code..."
                          value={claudeCode}
                          onChange={(e) => setClaudeCode(e.target.value)}
                          disabled={signInSubmitting}
                        />
                      )}
                      {signInError && (
                        <p className="text-[11px] text-destructive">{signInError}</p>
                      )}
                    </div>
                  </div>
                )}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setSignInProgram(null);
                      setPlanPrompt(null);
                      setSignInError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  {signInProgram === "claude" && (
                    <Button
                      type="submit"
                      disabled={signInLoading || signInSubmitting || !planPrompt || !claudeCode.trim()}
                    >
                      {signInSubmitting ? "Verifying..." : "Continue"}
                    </Button>
                  )}
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </TabsContent>
      </Tabs>
    </div>
  );
}
