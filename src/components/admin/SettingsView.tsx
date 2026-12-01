"use client";

import React, { useState } from "react";
import { Plus, Eye, EyeOff, Lock, Trash2, ExternalLink, CheckCircle2, Copy } from "lucide-react";
import { useStore } from "@/context/StoreContext";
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

const INITIAL_PROVIDERS: ConnectedProvider[] = [
  {
    id: "plan:claude",
    name: "Claude",
    kind: "plan",
    badge: "Claude Pro or Max plan",
    enabled: true,
  },
  {
    id: "plan:chatgpt",
    name: "ChatGPT",
    kind: "plan",
    badge: "ChatGPT Plus or Pro plan",
    enabled: true,
  },
];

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
  const [requireAccountCheckout, setRequireAccountCheckout] = useState(true);

  // Midtrans Payments
  const [midtransProd, setMidtransProd] = useState(storeSettings.midtransProduction);
  const [merchantId, setMerchantId] = useState(storeSettings.midtransMerchantId);
  const [channels, setChannels] = useState({
    qris: true,
    bca: true,
    gopay: true,
    card: true,
  });

  // Connected Providers (1:1 mirror of agentic-ai-workspace)
  const [providers, setProviders] = useState<ConnectedProvider[]>(INITIAL_PROVIDERS);
  const [addOpen, setAddOpen] = useState(false);
  const [kind, setKind] = useState<ProviderKind>("anthropic");
  const [viaPlan, setViaPlan] = useState(false);
  const [provName, setProvName] = useState("Anthropic");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);

  // Subscription Sign-In Dialog
  const [signInProgram, setSignInProgram] = useState<PlanProgram | null>(null);
  const [claudeCode, setClaudeCode] = useState("");

  // Three Model Tiers
  const [thinkingModel, setThinkingModel] = useState("claude:opus");
  const [thinkingEffort, setThinkingEffort] = useState("high");
  const [defaultModel, setDefaultModel] = useState("claude:sonnet");
  const [defaultEffort, setDefaultEffort] = useState("medium");
  const [fastModel, setFastModel] = useState("claude:haiku");
  const [fastEffort, setFastEffort] = useState("low");

  const planProgram: PlanProgram | undefined =
    kind === "anthropic" ? "claude" : kind === "openai" ? "chatgpt" : undefined;
  const usingPlan = viaPlan && planProgram !== undefined;

  const triggerSaved = () => {
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    updateStoreSettings({
      ...storeSettings,
      storeName,
      supportEmail,
      signedUrlMinutes: Math.max(5, parseInt(signedUrlMinutes, 10) || 15),
      midtransProduction: midtransProd,
      midtransMerchantId: merchantId,
    });
    triggerSaved();
  };

  const handleAddKeyProvider = (e: React.FormEvent) => {
    e.preventDefault();
    if (!provName.trim() || !apiKey.trim()) return;
    const raw = apiKey.trim();
    const hint = raw.length > 8 ? `${raw.slice(0, 4)}…${raw.slice(-4)}` : "…key";
    setProviders((prev) => [
      ...prev,
      {
        id: `key-${Date.now()}`,
        name: provName.trim(),
        kind,
        badge: kind === "compatible" ? baseUrl.trim() || "localhost gateway" : "API key",
        keyHint: hint,
        enabled: true,
      },
    ]);
    setApiKey("");
    setBaseUrl("");
    setAddOpen(false);
  };

  const handleCompletePlanSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!signInProgram) return;
    const planId = `plan:${signInProgram}`;
    if (!providers.some((p) => p.id === planId)) {
      setProviders((prev) => [
        ...prev,
        {
          id: planId,
          name: signInProgram === "claude" ? "Claude" : "ChatGPT",
          kind: "plan",
          badge:
            signInProgram === "claude"
              ? "Claude Pro or Max plan"
              : "ChatGPT Plus or Pro plan",
          enabled: true,
        },
      ]);
    }
    setClaudeCode("");
    setSignInProgram(null);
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
        <TabsContent value="general">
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
                      onCheckedChange={(checked) =>
                        setProviders((prev) =>
                          prev.map((item) =>
                            item.id === p.id ? { ...item, enabled: checked } : item
                          )
                        )
                      }
                      aria-label={`Toggle ${p.name}`}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setProviders((prev) => prev.filter((item) => item.id !== p.id))
                      }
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
            title="Assistant models"
            description="Choose which model powers customer chat and writing assistance."
          >
            {[
              {
                label: "Thinking",
                hint: "Writing & planning",
                model: thinkingModel,
                setModel: setThinkingModel,
                effort: thinkingEffort,
                setEffort: setThinkingEffort,
              },
              {
                label: "Default",
                hint: "Customer music assistant",
                model: defaultModel,
                setModel: setDefaultModel,
                effort: defaultEffort,
                setEffort: setDefaultEffort,
              },
              {
                label: "Fast",
                hint: "Quick tags & summaries",
                model: fastModel,
                setModel: setFastModel,
                effort: fastEffort,
                setEffort: setFastEffort,
              },
            ].map((tier) => (
              <SettingsRow key={tier.label} label={tier.label} description={tier.hint}>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={tier.model} onValueChange={tier.setModel}>
                    <SelectTrigger className="h-8 w-44 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="claude:opus">Claude · Opus</SelectItem>
                      <SelectItem value="claude:sonnet">Claude · Sonnet</SelectItem>
                      <SelectItem value="claude:haiku">Claude · Haiku</SelectItem>
                      <SelectItem value="chatgpt:gpt-5-codex">ChatGPT · GPT-5 Codex</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={tier.effort} onValueChange={tier.setEffort}>
                    <SelectTrigger className="h-8 w-32 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Effort: low</SelectItem>
                      <SelectItem value="medium">Effort: medium</SelectItem>
                      <SelectItem value="high">Effort: high</SelectItem>
                      <SelectItem value="xhigh">Effort: xhigh</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </SettingsRow>
            ))}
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
                        setSignInProgram(planProgram);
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
          <Dialog open={!!signInProgram} onOpenChange={(open) => !open && setSignInProgram(null)}>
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
                <div className="space-y-3 text-xs">
                  <div className="space-y-2">
                    <p className="text-foreground">
                      1.{" "}
                      {signInProgram === "claude"
                        ? "Open Claude and sign in. It shows you a code when you are done."
                        : "Open ChatGPT and sign in."}
                    </p>
                    <Button type="button" variant="outline" size="sm" asChild>
                      <a
                        href={
                          signInProgram === "claude"
                            ? "https://claude.ai/login"
                            : "https://auth.openai.com/device"
                        }
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        <span>Open {signInProgram === "claude" ? "Claude" : "ChatGPT"}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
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
                        WDJB-49KQ
                      </div>
                    ) : (
                      <Input
                        required
                        placeholder="Paste authorization code..."
                        value={claudeCode}
                        onChange={(e) => setClaudeCode(e.target.value)}
                      />
                    )}
                  </div>
                </div>

                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setSignInProgram(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={signInProgram === "claude" && !claudeCode.trim()}>
                    Continue
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </TabsContent>
      </Tabs>
    </div>
  );
}
