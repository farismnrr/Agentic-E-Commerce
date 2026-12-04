import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  BadGatewayError,
  BadRequestError,
  RateLimitError,
} from "@/server/domain/errors";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { decryptSecret, validateLocalGatewayUrl } from "@/server/infrastructure/crypto/aes";
import { getSubscriptionStatus } from "@/lib/ai/cli-subscriptions";
import type {
  AgentMessage,
  AgentModelTurnResult,
  AgentToolCall,
} from "@/server/application/ai-concierge";
import type { AgentToolJsonDefinition } from "@/server/domain/ai/agent-tools";
import { extractQueryFacets } from "@/server/domain/ai/catalog-retrieval";

const SAFE_CLI_ENV_KEYS = ["PATH", "LANG", "LC_ALL", "TZ", "TERM", "NODE_ENV"] as const;

/**
 * Builds a strictly allowlisted environment for child CLI processes.
 * Prevents leaking DATABASE_URL, MIDTRANS_SERVER_KEY, JWT_SECRET, or API keys.
 */
export function buildSanitizedCliEnv(
  extra: Record<string, string>,
  sourceEnv: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
  const clean: Record<string, string | undefined> = {};
  for (const key of SAFE_CLI_ENV_KEYS) {
    const val = sourceEnv[key];
    if (typeof val === "string" && val.length > 0) {
      clean[key] = val;
    }
  }
  return { ...clean, ...extra } as NodeJS.ProcessEnv;
}

export class CliConcurrencyLimiter {
  private active = 0;

  constructor(private readonly maxConcurrent: number) {}

  get activeCount(): number {
    return this.active;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      throw new RateLimitError(
        "AI CLI runtime is at capacity. Please retry shortly or switch to an API provider."
      );
    }
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
    }
  }
}

function getCliConcurrencyLimit(): number {
  const raw = parseInt(process.env.AI_CLI_MAX_CONCURRENCY?.trim() || "2", 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 2;
}

const cliLimiter = new CliConcurrencyLimiter(getCliConcurrencyLimit());

export function assertCliRuntimeAllowed(): void {
  const allowFlag = process.env.AI_ALLOW_CLI_RUNTIME?.trim().toLowerCase();
  if (allowFlag === "false") {
    throw new BadRequestError(
      "CLI-based AI runtime is disabled by AI_ALLOW_CLI_RUNTIME=false. Configure an API provider in Dashboard Settings."
    );
  }
  if (process.env.NODE_ENV === "production" && allowFlag !== "true") {
    throw new BadRequestError(
      "CLI-based AI runtimes are disabled in production by default. Configure an API key provider or explicitly set AI_ALLOW_CLI_RUNTIME=true."
    );
  }
}

function runCliNoStdin(
  bin: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeoutMs = 60_000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
      reject(new Error(`${bin} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < 4 * 1024 * 1024) stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4 * 1024 * 1024) stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) return;
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(stderr.trim() || `${bin} exited with code ${code ?? "unknown"}`));
      }
    });
  });
}

async function resolveActiveProviderConfig(): Promise<{
  providerId: string;
  model: string;
}> {
  if (process.env.AI_PROVIDER?.trim().toLowerCase() === "mock") {
    return { providerId: "mock", model: "solstave-mock-agent-v1" };
  }

  const settings = await queryOne<{
    active_ai_provider: string | null;
    active_ai_model: string | null;
  }>(`SELECT active_ai_provider, active_ai_model FROM store_settings WHERE id = 1`);

  const providerId = settings?.active_ai_provider;
  const model = settings?.active_ai_model;

  if (!providerId || !model) {
    throw new BadRequestError("No active AI provider/model is configured in Dashboard Settings.");
  }

  return { providerId, model };
}

async function runCliProviderPrompt(params: {
  providerId: "plan:chatgpt" | "plan:claude";
  model: string;
  combinedPrompt: string;
}): Promise<{ text: string; providerLabel: string; model: string }> {
  assertCliRuntimeAllowed();

  if (params.providerId === "plan:chatgpt") {
    const status = await getSubscriptionStatus("chatgpt");
    if (!status.connected) {
      throw new BadRequestError("ChatGPT subscription is not signed in.");
    }
    const baseDir = process.env.AI_PLAN_AUTH_DIR?.trim() || "/data/ai-plans";
    const codexHome = path.join(baseDir, "codex");
    const bin = process.env.CODEX_CLI_BIN?.trim() || "codex";
    const outFile = `/tmp/solstave-codex-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`;
    const env = buildSanitizedCliEnv({ HOME: codexHome, CODEX_HOME: codexHome });

    return cliLimiter.run(async () => {
      try {
        await runCliNoStdin(
          bin,
          [
            "exec",
            "--skip-git-repo-check",
            "--sandbox",
            "read-only",
            "--model",
            params.model,
            "--output-last-message",
            outFile,
            params.combinedPrompt,
          ],
          env,
          60_000
        );
        const reply = fs.existsSync(outFile) ? fs.readFileSync(outFile, "utf8").trim() : "";
        if (!reply) throw new BadGatewayError("Codex returned an empty response.");
        return { text: reply, providerLabel: "ChatGPT Plan", model: params.model };
      } catch (err) {
        if (err instanceof BadGatewayError || err instanceof RateLimitError) throw err;
        console.error("[AI Runner]", params.providerId, err instanceof Error ? err.message : err);
        throw new BadGatewayError(
          "The active AI provider failed to respond. Check Dashboard Settings."
        );
      } finally {
        if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
      }
    });
  }

  const status = await getSubscriptionStatus("claude");
  if (!status.connected) {
    throw new BadRequestError("Claude subscription is not signed in.");
  }
  const baseDir = process.env.AI_PLAN_AUTH_DIR?.trim() || "/data/ai-plans";
  const claudeHome = path.join(baseDir, "claude");
  const bin = process.env.CLAUDE_CLI_BIN?.trim() || "claude";
  const env = buildSanitizedCliEnv({
    HOME: claudeHome,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    DISABLE_AUTOUPDATER: "1",
  });

  return cliLimiter.run(async () => {
    try {
      const { stdout } = await runCliNoStdin(
        bin,
        ["-p", "--model", params.model, params.combinedPrompt],
        env,
        60_000
      );
      const reply = stdout.trim();
      if (!reply) throw new BadGatewayError("Claude returned an empty response.");
      return { text: reply, providerLabel: "Claude Plan", model: params.model };
    } catch (err) {
      if (err instanceof BadGatewayError || err instanceof RateLimitError) throw err;
      console.error("[AI Runner]", params.providerId, err instanceof Error ? err.message : err);
      throw new BadGatewayError(
        "The active AI provider failed to respond. Check Dashboard Settings."
      );
    }
  });
}

export async function runActiveAiPrompt(params: {
  systemPrompt: string;
  userPrompt: string;
}): Promise<{ text: string; providerLabel: string; model: string }> {
  const { providerId, model } = await resolveActiveProviderConfig();

  if (providerId === "mock") {
    return {
      text: "Mock AI response generated in local demo mode.",
      providerLabel: "Mock Local Agent",
      model,
    };
  }

  const combinedPrompt = `${params.systemPrompt}\n\nUser request:\n${params.userPrompt}`;

  if (providerId === "plan:chatgpt" || providerId === "plan:claude") {
    return runCliProviderPrompt({ providerId, model, combinedPrompt });
  }

  const provider = await queryOne<{
    id: string;
    name: string;
    kind: "anthropic" | "openai" | "compatible";
    base_url: string;
    encrypted_api_key: string;
    enabled: boolean;
  }>(`SELECT * FROM ai_providers WHERE id = $1`, [providerId]);

  if (!provider || !provider.enabled) {
    throw new BadRequestError("Selected AI provider is not enabled.");
  }

  const apiKey = decryptSecret(provider.encrypted_api_key);

  if (provider.kind === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 600,
        system: params.systemPrompt,
        messages: [{ role: "user", content: params.userPrompt }],
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      content?: Array<{ text?: string }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new BadGatewayError(json.error?.message || `Anthropic HTTP ${res.status}`);
    }
    const text = json.content?.[0]?.text?.trim() ?? "";
    return { text, providerLabel: provider.name, model };
  }

  const baseUrl =
    provider.kind === "openai"
      ? "https://api.openai.com/v1"
      : validateLocalGatewayUrl(provider.base_url);

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(30_000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: params.systemPrompt },
        { role: "user", content: params.userPrompt },
      ],
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new BadGatewayError(json.error?.message || `OpenAI HTTP ${res.status}`);
  }
  const text = json.choices?.[0]?.message?.content?.trim() ?? "";
  return { text, providerLabel: provider.name, model };
}

function runMockAgentTurn(messages: AgentMessage[]): AgentModelTurnResult {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
  const query = lastUserMsg && lastUserMsg.role === "user" ? lastUserMsg.text : "";
  const toolResultsMsg = [...messages]
    .reverse()
    .find((m) => m.role === "tool_results");

  if (!toolResultsMsg) {
    const facets = extractQueryFacets(query);
    return {
      text: "",
      toolCalls: [
        {
          id: "mock-call-1",
          name: "search_catalog",
          arguments: {
            query: query || "sheet music",
            ...(facets.exactInstrument || facets.instrument
              ? { instrument: facets.exactInstrument ?? facets.instrument ?? undefined }
              : {}),
            ...(facets.difficulty ? { difficulty: facets.difficulty } : {}),
            ...(facets.priceType !== "all" ? { priceType: facets.priceType } : {}),
            ...(facets.maxBudget !== null ? { maxPriceIdr: facets.maxBudget } : {}),
            ...(facets.eraHint ? { eraHint: facets.eraHint } : {}),
            limit: 3,
          },
        },
      ],
    };
  }

  const results =
    toolResultsMsg.role === "tool_results" ? toolResultsMsg.results : [];
  const searchResult = results.find((r) => r.name === "search_catalog");
  const cartResult = results.find((r) => r.name === "propose_add_to_cart");

  if (searchResult && !cartResult) {
    const parsed = JSON.parse(searchResult.content) as {
      scores?: Array<{
        id: string;
        title: string;
        composer: string;
        difficulty: string;
        priceIdr: number;
        isFree: boolean;
      }>;
    };
    const scores = parsed.scores ?? [];
    const wantsCart = /\b(add|put|tambah|masukin)\b.*\b(cart|bag|keranjang)\b/i.test(query);

    if (wantsCart && scores[0] && !scores[0].isFree) {
      return {
        text: "",
        toolCalls: [
          {
            id: "mock-call-2",
            name: "propose_add_to_cart",
            arguments: {
              scoreId: scores[0].id,
              reason: "Top matching paid score requested for cart.",
            },
          },
        ],
      };
    }

    if (scores.length === 0) {
      return {
        text: "Solstave does not currently have a matching score for that request. Try another instrument, difficulty, or browse the catalog.",
        toolCalls: [],
      };
    }

    const summary = scores
      .map(
        (s) =>
          `${s.title} (${s.difficulty}, ${s.isFree ? "Free" : `Rp ${s.priceIdr.toLocaleString("id-ID")}`})`
      )
      .join("; ");
    return {
      text: `Here are the top matching scores in our catalog: ${summary}.`,
      toolCalls: [],
    };
  }

  if (cartResult) {
    const parsed = JSON.parse(cartResult.content) as {
      title?: string;
      priceIdr?: number;
    };
    return {
      text: `I've added ${parsed.title ?? "the selected score"} (Rp ${(parsed.priceIdr ?? 0).toLocaleString("id-ID")}) to your cart. Please review your cart and confirm checkout when you're ready.`,
      toolCalls: [],
    };
  }

  return {
    text: "Let me know which instrument or piece you'd like to explore!",
    toolCalls: [],
  };
}

function serializeMessagesForCli(
  systemPrompt: string,
  messages: AgentMessage[],
  tools: readonly AgentToolJsonDefinition[]
): string {
  const toolSpec = JSON.stringify(
    tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }))
  );
  const historyText = messages
    .map((m) => {
      if (m.role === "user") return `User: ${m.text}`;
      if (m.role === "assistant") {
        return `Assistant: ${m.text}${m.toolCalls ? ` [ToolCalls: ${JSON.stringify(m.toolCalls)}]` : ""}`;
      }
      return `ToolResults: ${JSON.stringify(m.results)}`;
    })
    .join("\n");

  return [
    systemPrompt,
    "",
    "Available tools (JSON):",
    toolSpec,
    "",
    "To call a tool, respond ONLY with JSON: {\"toolCalls\":[{\"id\":\"call_1\",\"name\":\"...\",\"arguments\":{...}}]}",
    "Otherwise respond ONLY with JSON: {\"text\":\"your final reply\"}",
    "",
    historyText,
  ].join("\n");
}

function parseCliAgentTurn(rawText: string): AgentModelTurnResult {
  const trimmed = rawText.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        text?: string;
        toolCalls?: AgentToolCall[];
      };
      if (Array.isArray(parsed.toolCalls) && parsed.toolCalls.length > 0) {
        return {
          text: typeof parsed.text === "string" ? parsed.text : "",
          toolCalls: parsed.toolCalls,
        };
      }
      if (typeof parsed.text === "string") {
        return { text: parsed.text, toolCalls: [] };
      }
    } catch {
      // Fall through to plain text reply
    }
  }
  return { text: trimmed, toolCalls: [] };
}

/**
 * Executes a single model turn for the ReAct AI Concierge with native tool calling
 * (Anthropic `tool_use`/`tool_result`, OpenAI `tools`/`tool_calls`, CLI JSON, or explicit `mock`).
 */
export async function runActiveAiAgentTurn(params: {
  systemPrompt: string;
  messages: AgentMessage[];
  tools: readonly AgentToolJsonDefinition[];
}): Promise<AgentModelTurnResult> {
  const { providerId, model } = await resolveActiveProviderConfig();

  if (providerId === "mock") {
    return runMockAgentTurn(params.messages);
  }

  if (providerId === "plan:chatgpt" || providerId === "plan:claude") {
    const combinedPrompt = serializeMessagesForCli(
      params.systemPrompt,
      params.messages,
      params.tools
    );
    const cliRes = await runCliProviderPrompt({ providerId, model, combinedPrompt });
    return parseCliAgentTurn(cliRes.text);
  }

  const provider = await queryOne<{
    id: string;
    name: string;
    kind: "anthropic" | "openai" | "compatible";
    base_url: string;
    encrypted_api_key: string;
    enabled: boolean;
  }>(`SELECT * FROM ai_providers WHERE id = $1`, [providerId]);

  if (!provider || !provider.enabled) {
    throw new BadRequestError("Selected AI provider is not enabled.");
  }

  const apiKey = decryptSecret(provider.encrypted_api_key);

  if (provider.kind === "anthropic") {
    const anthropicMessages = params.messages.map((m) => {
      if (m.role === "user") {
        return { role: "user", content: m.text };
      }
      if (m.role === "assistant") {
        const blocks: Array<Record<string, unknown>> = [];
        if (m.text) blocks.push({ type: "text", text: m.text });
        for (const tc of m.toolCalls ?? []) {
          blocks.push({
            type: "tool_use",
            id: tc.id,
            name: tc.name,
            input: tc.arguments ?? {},
          });
        }
        return { role: "assistant", content: blocks.length > 0 ? blocks : m.text };
      }
      return {
        role: "user",
        content: m.results.map((r) => ({
          type: "tool_result",
          tool_use_id: r.toolCallId,
          content: r.content,
          ...(r.isError ? { is_error: true } : {}),
        })),
      };
    });

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 800,
        system: params.systemPrompt,
        tools: params.tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema,
        })),
        messages: anthropicMessages,
      }),
    });

    const json = (await res.json().catch(() => ({}))) as {
      content?: Array<{
        type: string;
        text?: string;
        id?: string;
        name?: string;
        input?: unknown;
      }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new BadGatewayError(json.error?.message || `Anthropic HTTP ${res.status}`);
    }

    const blocks = json.content ?? [];
    const text = blocks
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("\n")
      .trim();
    const toolCalls: AgentToolCall[] = blocks
      .filter((b) => b.type === "tool_use" && b.id && b.name)
      .map((b) => ({
        id: b.id!,
        name: b.name!,
        arguments: b.input ?? {},
      }));

    return { text, toolCalls };
  }

  // OpenAI / OpenAI-compatible tool calling
  const openAiMessages: Array<Record<string, unknown>> = [
    { role: "system", content: params.systemPrompt },
  ];
  for (const m of params.messages) {
    if (m.role === "user") {
      openAiMessages.push({ role: "user", content: m.text });
    } else if (m.role === "assistant") {
      openAiMessages.push({
        role: "assistant",
        content: m.text || null,
        ...(m.toolCalls && m.toolCalls.length > 0
          ? {
              tool_calls: m.toolCalls.map((tc) => ({
                id: tc.id,
                type: "function",
                function: {
                  name: tc.name,
                  arguments: JSON.stringify(tc.arguments ?? {}),
                },
              })),
            }
          : {}),
      });
    } else {
      for (const r of m.results) {
        openAiMessages.push({
          role: "tool",
          tool_call_id: r.toolCallId,
          content: r.content,
        });
      }
    }
  }

  const baseUrl =
    provider.kind === "openai"
      ? "https://api.openai.com/v1"
      : validateLocalGatewayUrl(provider.base_url);

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(30_000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: openAiMessages,
      tools: params.tools.map((t) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.inputSchema,
        },
      })),
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
    }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new BadGatewayError(json.error?.message || `OpenAI HTTP ${res.status}`);
  }

  const msg = json.choices?.[0]?.message;
  const toolCalls: AgentToolCall[] = (msg?.tool_calls ?? [])
    .filter((tc) => tc.id && tc.function?.name)
    .map((tc) => {
      let parsedArgs: unknown = {};
      try {
        parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
      } catch {
        parsedArgs = {};
      }
      return {
        id: tc.id,
        name: tc.function!.name!,
        arguments: parsedArgs,
      };
    });

  return {
    text: msg?.content?.trim() ?? "",
    toolCalls,
  };
}
