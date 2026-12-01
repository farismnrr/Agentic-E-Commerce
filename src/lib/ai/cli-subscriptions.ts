import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type PlanProgram = "claude" | "chatgpt";

export interface SubscriptionModel {
  id: string;
  label: string;
}

export interface SubscriptionPrompt {
  url: string;
  code?: string;
}

export interface SubscriptionState {
  connected: boolean;
  prompt?: SubscriptionPrompt;
}

export type SubscriptionErrorCode =
  | "bad_code"
  | "no_sign_in"
  | "sign_in_failed"
  | "unavailable";

export class SubscriptionError extends Error {
  readonly code: SubscriptionErrorCode;
  readonly status: number;

  constructor(code: SubscriptionErrorCode, message?: string) {
    super(message ?? code);
    this.name = "SubscriptionError";
    this.code = code;
    this.status =
      code === "bad_code"
        ? 422
        : code === "no_sign_in"
          ? 409
          : code === "unavailable"
            ? 503
            : 502;
  }
}

const SIGN_IN_WINDOW_MS = 15 * 60 * 1000;
const PROMPT_WAIT_MS = 45 * 1000;
const CODE_WAIT_MS = 90 * 1000;
const STATUS_WAIT_MS = 30 * 1000;
const MAX_OUTPUT_CHARS = 16 * 1024;

const ANSI_ESCAPE_RE = /\x1b\[[0-9;]*[A-Za-z]/g;
const CLAUDE_URL_RE = /https:\/\/claude\.(?:com|ai)\/\S+/;
const OPENAI_URL_RE = /https:\/\/auth\.openai\.com\/\S+/;
const DEVICE_CODE_RE = /\b[A-Z0-9]{4}-[A-Z0-9]{4,6}\b/;
const CODE_SHAPE_RE = /^[A-Za-z0-9._~#%+/=:-]{8,512}$/;

interface ActiveSignIn {
  program: PlanProgram;
  child: ChildProcessWithoutNullStreams;
  buffer: string;
  prompt?: SubscriptionPrompt;
  promptResolvers: Array<(prompt: SubscriptionPrompt) => void>;
  promptRejectors: Array<(err: Error) => void>;
  done: Promise<boolean>;
  settled: boolean;
  ok: boolean;
  timeoutId: ReturnType<typeof setTimeout>;
}

const globalForCli = globalThis as unknown as {
  __solstaveActiveSignIns?: Map<PlanProgram, ActiveSignIn>;
  __solstaveModelCache?: Map<PlanProgram, { at: number; models: SubscriptionModel[] }>;
};

const activeSignIns =
  globalForCli.__solstaveActiveSignIns ?? new Map<PlanProgram, ActiveSignIn>();
globalForCli.__solstaveActiveSignIns = activeSignIns;

const modelCache =
  globalForCli.__solstaveModelCache ??
  new Map<PlanProgram, { at: number; models: SubscriptionModel[] }>();
globalForCli.__solstaveModelCache = modelCache;

const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

export function parseProgram(raw: string): PlanProgram | null {
  if (raw === "claude" || raw === "chatgpt") return raw;
  return null;
}

function getProgramConfig(program: PlanProgram) {
  const baseDir = process.env.AI_PLAN_AUTH_DIR?.trim() || "/data/ai-plans";
  const claudeBin = process.env.CLAUDE_CLI_BIN?.trim() || "claude";
  const codexBin = process.env.CODEX_CLI_BIN?.trim() || "codex";

  if (program === "chatgpt") {
    const homeDir = path.join(baseDir, "codex");
    fs.mkdirSync(homeDir, { recursive: true });
    return {
      bin: codexBin,
      loginArgs: ["login", "--device-auth"],
      statusArgs: ["login", "status"],
      logoutArgs: ["logout"],
      env: {
        ...process.env,
        HOME: homeDir,
        CODEX_HOME: homeDir,
      },
    };
  }

  const homeDir = path.join(baseDir, "claude");
  fs.mkdirSync(homeDir, { recursive: true });
  return {
    bin: claudeBin,
    loginArgs: ["auth", "login", "--claudeai"],
    statusArgs: ["auth", "status"],
    logoutArgs: ["auth", "logout"],
    env: {
      ...process.env,
      HOME: homeDir,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      DISABLE_AUTOUPDATER: "1",
      BROWSER: "false",
    },
  };
}

function runSimpleCommand(
  bin: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeoutMs: number
): Promise<number> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(bin, args, { env, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        reject(new SubscriptionError("unavailable"));
      }
    }, timeoutMs);

    child.on("error", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new SubscriptionError("unavailable"));
      }
    });

    child.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(code ?? 1);
      }
    });
  });
}

function extractPrompt(program: PlanProgram, rawText: string): SubscriptionPrompt | undefined {
  const lastNewline = rawText.lastIndexOf("\n");
  const completeLines = lastNewline >= 0 ? rawText.slice(0, lastNewline) : rawText;
  const clean = completeLines.replace(ANSI_ESCAPE_RE, "");

  if (program === "chatgpt") {
    const url = clean.match(OPENAI_URL_RE)?.[0];
    const code = clean.match(DEVICE_CODE_RE)?.[0];
    if (url && code) return { url, code };
    return undefined;
  }

  const url = clean.match(CLAUDE_URL_RE)?.[0];
  if (url) return { url };
  return undefined;
}

function beginSignIn(program: PlanProgram): ActiveSignIn {
  const existing = activeSignIns.get(program);
  if (existing && !existing.settled) {
    return existing;
  }

  const cfg = getProgramConfig(program);
  const child = spawn(cfg.bin, cfg.loginArgs, {
    env: cfg.env,
    stdio: ["pipe", "pipe", "pipe"],
  });

  let resolveDone!: (ok: boolean) => void;
  const done = new Promise<boolean>((res) => {
    resolveDone = res;
  });

  const si: ActiveSignIn = {
    program,
    child,
    buffer: "",
    promptResolvers: [],
    promptRejectors: [],
    done,
    settled: false,
    ok: false,
    timeoutId: setTimeout(() => {
      if (!si.settled) {
        child.kill("SIGKILL");
      }
    }, SIGN_IN_WINDOW_MS),
  };

  activeSignIns.set(program, si);

  const onChunk = (chunk: Buffer) => {
    if (si.buffer.length < MAX_OUTPUT_CHARS) {
      si.buffer += chunk.toString("utf8");
    }
    if (!si.prompt) {
      const found = extractPrompt(program, si.buffer);
      if (found) {
        si.prompt = found;
        for (const res of si.promptResolvers.splice(0)) {
          res(found);
        }
        si.promptRejectors.length = 0;
      }
    }
  };

  child.stdout.on("data", onChunk);
  child.stderr.on("data", onChunk);

  const finish = (ok: boolean, err?: Error) => {
    if (si.settled) return;
    si.settled = true;
    si.ok = ok;
    clearTimeout(si.timeoutId);
    if (activeSignIns.get(program) === si) {
      activeSignIns.delete(program);
    }
    if (!si.prompt) {
      const rejectErr = err ?? new SubscriptionError("sign_in_failed");
      for (const rej of si.promptRejectors.splice(0)) {
        rej(rejectErr);
      }
      si.promptResolvers.length = 0;
    }
    resolveDone(ok);
  };

  child.on("error", () => finish(false, new SubscriptionError("unavailable")));
  child.on("close", (code) => finish(code === 0));

  return si;
}

export async function getSubscriptionStatus(program: PlanProgram): Promise<SubscriptionState> {
  const active = activeSignIns.get(program);
  if (active && !active.settled) {
    return {
      connected: false,
      prompt: active.prompt,
    };
  }

  const cfg = getProgramConfig(program);
  const exitCode = await runSimpleCommand(cfg.bin, cfg.statusArgs, cfg.env, STATUS_WAIT_MS);
  return { connected: exitCode === 0 };
}

export async function startSubscriptionSignIn(program: PlanProgram): Promise<SubscriptionPrompt> {
  const si = beginSignIn(program);
  if (si.prompt) return si.prompt;

  return new Promise<SubscriptionPrompt>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!si.settled) {
        si.child.kill("SIGKILL");
      }
      reject(new SubscriptionError("sign_in_failed"));
    }, PROMPT_WAIT_MS);

    si.promptResolvers.push((prompt) => {
      clearTimeout(timer);
      resolve(prompt);
    });
    si.promptRejectors.push((err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function submitSubscriptionCode(program: PlanProgram, rawCode: string): Promise<void> {
  const code = rawCode.trim();
  if (!CODE_SHAPE_RE.test(code)) {
    throw new SubscriptionError("bad_code");
  }

  const si = activeSignIns.get(program);
  if (!si || si.settled || !si.child.stdin.writable) {
    throw new SubscriptionError("no_sign_in");
  }

  si.child.stdin.write(`${code}\n`);

  const ok = await Promise.race([
    si.done,
    new Promise<boolean>((resolve) => {
      setTimeout(() => {
        if (!si.settled) {
          si.child.kill("SIGKILL");
        }
        resolve(false);
      }, CODE_WAIT_MS);
    }),
  ]);

  if (!ok) {
    throw new SubscriptionError("sign_in_failed");
  }
}

export async function disconnectSubscription(program: PlanProgram): Promise<void> {
  const si = activeSignIns.get(program);
  if (si && !si.settled) {
    si.child.kill("SIGKILL");
    activeSignIns.delete(program);
  }
  modelCache.delete(program);

  const cfg = getProgramConfig(program);
  await runSimpleCommand(cfg.bin, cfg.logoutArgs, cfg.env, STATUS_WAIT_MS);
}

const CLAUDE_PLAN_MODELS: SubscriptionModel[] = [
  { id: "sonnet", label: "Claude Sonnet" },
  { id: "opus", label: "Claude Opus" },
  { id: "haiku", label: "Claude Haiku" },
];

interface CodexModelEntry {
  slug?: string;
  display_name?: string;
  visibility?: string;
  priority?: number;
}

export async function getSubscriptionModels(program: PlanProgram): Promise<SubscriptionModel[]> {
  if (program === "claude") {
    return CLAUDE_PLAN_MODELS;
  }

  const cached = modelCache.get(program);
  if (cached && Date.now() - cached.at < MODEL_CACHE_TTL_MS) {
    return cached.models;
  }

  const cfg = getProgramConfig("chatgpt");
  try {
    const { stdout } = await execFileAsync(cfg.bin, ["debug", "models"], {
      env: cfg.env,
      timeout: STATUS_WAIT_MS,
      maxBuffer: 10 * 1024 * 1024,
    });
    const parsed = JSON.parse(stdout) as { models?: CodexModelEntry[] };
    const models = (parsed.models ?? [])
      .filter((m) => m.visibility === "list" && typeof m.slug === "string" && m.slug.length > 0)
      .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
      .map((m) => ({
        id: m.slug as string,
        label: m.display_name || (m.slug as string),
      }));

    if (models.length > 0) {
      modelCache.set(program, { at: Date.now(), models });
    }
    return models;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Failed to load Codex models";
    throw new SubscriptionError("unavailable", detail);
  }
}
