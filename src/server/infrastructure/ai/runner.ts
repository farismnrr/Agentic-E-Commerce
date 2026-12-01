import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { BadGatewayError, BadRequestError } from "@/server/domain/errors";
import { queryOne } from "@/server/infrastructure/postgres/db";
import { decryptSecret, validateLocalGatewayUrl } from "@/server/infrastructure/crypto/aes";
import { getSubscriptionStatus } from "@/lib/ai/cli-subscriptions";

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

export async function runActiveAiPrompt(params: {
  systemPrompt: string;
  userPrompt: string;
}): Promise<{ text: string; providerLabel: string; model: string }> {
  const settings = await queryOne<{
    active_ai_provider: string | null;
    active_ai_model: string | null;
  }>(`SELECT active_ai_provider, active_ai_model FROM store_settings WHERE id = 1`);

  const providerId = settings?.active_ai_provider;
  const model = settings?.active_ai_model;

  if (!providerId || !model) {
    throw new BadRequestError("No active AI provider/model is configured in Dashboard Settings.");
  }

  const combinedPrompt = `${params.systemPrompt}\n\nUser request:\n${params.userPrompt}`;

  // 1. Subscription Plan CLIs
  if (providerId === "plan:chatgpt") {
    const status = await getSubscriptionStatus("chatgpt");
    if (!status.connected) {
      throw new BadRequestError("ChatGPT subscription is not signed in.");
    }
    const baseDir = process.env.AI_PLAN_AUTH_DIR?.trim() || "/data/ai-plans";
    const codexHome = path.join(baseDir, "codex");
    const bin = process.env.CODEX_CLI_BIN?.trim() || "codex";
    const outFile = `/tmp/solstave-codex-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`;
    try {
      await runCliNoStdin(
        bin,
        [
          "exec",
          "--skip-git-repo-check",
          "--sandbox",
          "read-only",
          "--model",
          model,
          "--output-last-message",
          outFile,
          combinedPrompt,
        ],
        { ...process.env, HOME: codexHome, CODEX_HOME: codexHome },
        60_000
      );
      const reply = fs.existsSync(outFile) ? fs.readFileSync(outFile, "utf8").trim() : "";
      if (!reply) throw new BadGatewayError("Codex returned an empty response.");
      return { text: reply, providerLabel: "ChatGPT Plan", model };
    } catch (err) {
      if (err instanceof BadGatewayError) throw err;
      console.error("[AI Runner]", providerId, err instanceof Error ? err.message : err);
      throw new BadGatewayError(
        "The active AI provider failed to respond. Check Dashboard Settings."
      );
    } finally {
      if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
    }
  }

  if (providerId === "plan:claude") {
    const status = await getSubscriptionStatus("claude");
    if (!status.connected) {
      throw new BadRequestError("Claude subscription is not signed in.");
    }
    const baseDir = process.env.AI_PLAN_AUTH_DIR?.trim() || "/data/ai-plans";
    const claudeHome = path.join(baseDir, "claude");
    const bin = process.env.CLAUDE_CLI_BIN?.trim() || "claude";
    try {
      const { stdout } = await runCliNoStdin(
        bin,
        ["-p", "--model", model, combinedPrompt],
        {
          ...process.env,
          HOME: claudeHome,
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
          DISABLE_AUTOUPDATER: "1",
        },
        60_000
      );
      const reply = stdout.trim();
      if (!reply) throw new BadGatewayError("Claude returned an empty response.");
      return { text: reply, providerLabel: "Claude Plan", model };
    } catch (err) {
      if (err instanceof BadGatewayError) throw err;
      console.error("[AI Runner]", providerId, err instanceof Error ? err.message : err);
      throw new BadGatewayError(
        "The active AI provider failed to respond. Check Dashboard Settings."
      );
    }
  }

  // 2. Encrypted API Key Providers (from ai_providers table)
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
