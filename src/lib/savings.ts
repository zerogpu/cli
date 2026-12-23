import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { configDir } from "./config.js";
import type { ResponsesUsage } from "./responses.js";

// What the offloaded work would have cost on Claude, per 1M tokens (in / out).
// Tweak these in one place if Anthropic pricing changes.
const CLAUDE_PRICING: Record<string, { in: number; out: number }> = {
  "claude-opus-4-8": { in: 5, out: 25 },
  "claude-opus-4-7": { in: 5, out: 25 },
  "claude-opus-4-6": { in: 5, out: 25 },
  "claude-sonnet-4-6": { in: 3, out: 15 },
  "claude-haiku-4-5": { in: 1, out: 5 },
  "claude-fable-5": { in: 10, out: 50 },
};

const DEFAULT_BASELINE = "claude-opus-4-8";

// Actual ZeroGPU pricing per 1M tokens (in / out), per model.
// Source: https://docs.zerogpu.ai model catalog. Exported so a test can pin
// this table to the published catalog — see tests/savings.test.ts.
export const ZGPU_PRICING: Record<string, { in: number; out: number }> = {
  "gpt-4.1-mini": { in: 0.4, out: 1.6 },
  "gpt-6-luna": { in: 0.1, out: 0.5 },
  "gpt-5.6-luna": { in: 0.2, out: 1.2 },
  "gpt-5.4-nano": { in: 0.2, out: 1.25 },
  "gpt-oss-120b": { in: 0.15, out: 0.6 },
  "qwen3-30b-a3b-fp8": { in: 0.1, out: 0.45 },
  "qwen3.6-35b-a3b": { in: 0.2, out: 1.5 },
  "glm-5.3-flash": { in: 0.1, out: 0.3 },
  "deepseek-v4.1-flash": { in: 0.1, out: 0.5 },
  "deepseek-v4.1-flash-1017": { in: 0.1, out: 0.5 },
  "deepseek-v4.1-flash-1214": { in: 0.1, out: 0.5 },
  "ergo-1.0": { in: 1, out: 3 },
  "mimo-v2.6-flash": { in: 0.1, out: 0.28 },
  "inkling-2-mini": { in: 0.05, out: 0.25 },
  "ternary-bonsai-2-27b": { in: 0.1, out: 0.6 },
  "gemma-4-31b-it": { in: 0.2, out: 0.4 },
  "gemma-4-26b-a4b-it": { in: 0.1, out: 0.4 },
  // Billed per page read, not per token — see ZGPU_PAGE_PRICING.
  "unlimited-ocr": { in: 0, out: 0 },
  "llama-guard-4-12b": { in: 0.18, out: 0.18 },
  "llama-3.1-8b-instruct-fast": { in: 0.15, out: 0.28 },
  "llama-3.2-3b-instruct-fast": { in: 0.05, out: 0.3 },
  "gpt-oss-20b": { in: 0.02, out: 0.1 },
  "zlm-v1-tool-decisions": { in: 0.04, out: 0 },
  "zlm-v1-iab-classify-edge": { in: 0.04, out: 0 },
  "zlm-v2-iab-classify-edge-enriched": { in: 0.04, out: 0 },
  "zlm-v1-iab-domain-classifier": { in: 0.02, out: 0 },
  "zlm-v1-signal-extract": { in: 0.02, out: 0 },
  "gliner2.5-base-v1": { in: 0.02, out: 0.05 },
  "gliner2.5-multi-v1": { in: 0.02, out: 0.05 },
  "gliner2.5-decide-v1": { in: 0.01, out: 0 },
  "d1.2": { in: 0.04, out: 0 },
  "deberta-v3-small": { in: 0.02, out: 0.05 },
  "zlm-v1-moderation-edge": { in: 0.04, out: 0 },
  // The speech models publish $0 for both token rates in the catalog.
  "whisper-tiny": { in: 0, out: 0 },
  "chatterbox-nano": { in: 0, out: 0 },
  "chatterbox": { in: 0, out: 0 },
  // Embedding models bill input tokens only; there are no output tokens to
  // charge, so `out: 0` is the real rate, not a placeholder.
  "all-minilm-l6-v2": { in: 0.004, out: 0 },
  "bge-small-en-v1.5": { in: 0.004, out: 0 },
};
// USD per page read, for models billed by the page rather than the token. Their
// per-token rates above are 0; the cost comes from `usage.pages_processed`.
export const ZGPU_PAGE_PRICING: Record<string, number> = {
  "unlimited-ocr": 0.001,
};

// Conservative fallback for any model id not in the table above: the priciest
// published rate, so an unlisted model never overstates savings. Currently
// ergo-1.0, which holds both the highest input and the highest output rate.
const ZGPU_FALLBACK = { in: 1, out: 3 };

// Cadence: aim to show the savings note roughly once every 2–3 routed calls,
// never twice in a row, and guaranteed within a bounded window.
const MIN_GAP = 2; // never show within this many calls of the last one
const MAX_GAP = 4; // guaranteed by here
const SHOW_PROBABILITY = 0.6; // per eligible call between MIN_GAP and MAX_GAP

// Force a celebratory note when cumulative savings crosses one of these dollar
// thresholds (subject to a small anti-clustering cooldown).
const MILESTONES_USD = [0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000];

export interface ModelSavings {
  requests: number;
  savingsUsd: number;
  tokens: number;
}

export interface SavingsState {
  version: number;
  totalSavingsUsd: number;
  totalTokens: number;
  totalRequests: number;
  firstRecordedAt: string | null;
  lastRecordedAt: string | null;
  byModel: Record<string, ModelSavings>;
  notice: { lastShownAtRequest: number; lastMilestoneUsd: number };
}

function freshState(): SavingsState {
  return {
    version: 1,
    totalSavingsUsd: 0,
    totalTokens: 0,
    totalRequests: 0,
    firstRecordedAt: null,
    lastRecordedAt: null,
    byModel: {},
    notice: { lastShownAtRequest: 0, lastMilestoneUsd: 0 },
  };
}

export function savingsPath(): string {
  return join(configDir(), "savings.json");
}

export function resolveBaselineModel(): string {
  const override = process.env["ZEROGPU_SAVINGS_MODEL"];
  if (override && CLAUDE_PRICING[override]) return override;
  return DEFAULT_BASELINE;
}

function pricingFor(model: string): { in: number; out: number } {
  return CLAUDE_PRICING[model] ?? CLAUDE_PRICING[DEFAULT_BASELINE]!;
}

// Fallback only — the API returns real token counts in `usage`.
export function estimateTokens(text: string | undefined): number {
  return Math.max(1, Math.ceil((text?.length ?? 0) / 4));
}

export function computeCallSavings(
  inputTokens: number,
  outputTokens: number,
  baseline: string,
  zgpuModel: string,
): { tokens: number; savingsUsd: number } {
  const claude = pricingFor(baseline);
  const zgpu = ZGPU_PRICING[zgpuModel] ?? ZGPU_FALLBACK;
  const claudeCost =
    (inputTokens * claude.in) / 1_000_000 +
    (outputTokens * claude.out) / 1_000_000;
  const zgpuCost =
    (inputTokens * zgpu.in) / 1_000_000 + (outputTokens * zgpu.out) / 1_000_000;
  return {
    tokens: inputTokens + outputTokens,
    savingsUsd: Math.max(0, claudeCost - zgpuCost),
  };
}

export function readSavings(): SavingsState {
  const path = savingsPath();
  if (!existsSync(path)) return freshState();
  try {
    const raw = readFileSync(path, "utf8");
    const parsed = JSON.parse(raw) as Partial<SavingsState>;
    if (!parsed || typeof parsed !== "object") return freshState();
    return { ...freshState(), ...parsed, notice: { ...freshState().notice, ...parsed.notice } };
  } catch {
    return freshState();
  }
}

export function writeSavings(state: SavingsState): void {
  mkdirSync(configDir(), { recursive: true, mode: 0o700 });
  writeFileSync(savingsPath(), JSON.stringify(state, null, 2), { mode: 0o600 });
}

export function resetSavings(): void {
  writeSavings(freshState());
}

function highestMilestoneCrossed(usd: number): number {
  let crossed = 0;
  for (const m of MILESTONES_USD) {
    if (usd >= m) crossed = m;
  }
  return crossed;
}

// Decide whether to surface the note for the just-recorded state.
export function shouldShowNotice(
  state: SavingsState,
  random: () => number = Math.random,
): boolean {
  const gap = state.totalRequests - state.notice.lastShownAtRequest;
  const milestoneCrossed =
    highestMilestoneCrossed(state.totalSavingsUsd) > state.notice.lastMilestoneUsd;
  if (milestoneCrossed && gap >= 2) return true;
  if (gap < MIN_GAP) return false;
  if (gap >= MAX_GAP) return true;
  return random() < SHOW_PROBABILITY;
}

export interface RecordInput {
  model: string;
  usage?: ResponsesUsage;
  // Fallback text if the API ever omits usage.
  inputText?: string;
  outputText?: string;
}

// Best-effort: records the call and prints the savings note to stderr when the
// cadence says so. Never throws — savings tracking must not affect command
// output or exit codes.
export function recordAndMaybeNotify(input: RecordInput): void {
  try {
    const inputTokens =
      input.usage?.input_tokens ?? estimateTokens(input.inputText);
    const outputTokens =
      input.usage?.output_tokens ?? estimateTokens(input.outputText);

    const baseline = resolveBaselineModel();
    const { tokens, savingsUsd } = computeCallSavings(
      inputTokens,
      outputTokens,
      baseline,
      input.model,
    );

    const state = readSavings();
    const now = new Date().toISOString();

    state.totalSavingsUsd += savingsUsd;
    state.totalTokens += tokens;
    state.totalRequests += 1;
    state.firstRecordedAt = state.firstRecordedAt ?? now;
    state.lastRecordedAt = now;

    const m = (state.byModel[input.model] ??= {
      requests: 0,
      savingsUsd: 0,
      tokens: 0,
    });
    m.requests += 1;
    m.savingsUsd += savingsUsd;
    m.tokens += tokens;

    const show = shouldShowNotice(state);
    if (show) {
      state.notice.lastShownAtRequest = state.totalRequests;
      state.notice.lastMilestoneUsd = Math.max(
        state.notice.lastMilestoneUsd,
        highestMilestoneCrossed(state.totalSavingsUsd),
      );
    }

    writeSavings(state);

    if (show) process.stderr.write(formatNotice(state) + "\n");
  } catch {
    // swallow — never break a command over savings bookkeeping
  }
}

// ── formatting ──────────────────────────────────────────────────────────────

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Call-to-action appended to every savings message.
const CTA_NOTICE =
  "   → https://platform.zerogpu.ai for your detailed savings report · https://zerogpu.ai to learn more";
const CTA_REPORT =
  "→ See your detailed savings report at https://platform.zerogpu.ai\n→ Learn more at https://zerogpu.ai";

// Deliberately coarse: the dollar figure is an estimate (it assumes a baseline
// model), so we round to whole dollars and never imply cent-level precision.
function fmtUsd(n: number): string {
  if (n >= 1) return `≈ $${Math.round(n)}`;
  return "under $1";
}

function fmtTokensShort(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function fmtDate(iso: string | null, withYear: boolean): string {
  if (!iso) return "today";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "today";
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return withYear ? `${base}, ${d.getFullYear()}` : base;
}

export function formatNotice(state: SavingsState): string {
  return (
    `💰 ZeroGPU savings so far: ${fmtUsd(state.totalSavingsUsd)}  ` +
    `(≈ ${fmtTokensShort(state.totalTokens)} frontier-model tokens offloaded across ` +
    `${state.totalRequests} routed call${state.totalRequests === 1 ? "" : "s"} ` +
    `since ${fmtDate(state.firstRecordedAt, false)})\n` +
    CTA_NOTICE
  );
}

export function formatReport(state: SavingsState): string {
  const baseline = resolveBaselineModel();
  const lines: string[] = [];
  lines.push("💰 ZeroGPU Cost Savings");
  lines.push("───────────────────────");

  if (state.totalRequests === 0) {
    lines.push("No routed calls recorded yet.");
    lines.push("");
    lines.push(
      "Run a ZeroGPU task (chat, classify, extract, redact, summarize…) and your",
    );
    lines.push("savings will start accumulating here.");
    lines.push("");
    lines.push(CTA_REPORT);
    return lines.join("\n");
  }

  lines.push(`Saved so far:     ${fmtUsd(state.totalSavingsUsd)}  (vs baseline ${baseline})`);
  lines.push(
    `Tokens offloaded: ≈ ${state.totalTokens.toLocaleString("en-US")} frontier-model tokens`,
  );
  lines.push(`Routed calls:     ${state.totalRequests}`);
  lines.push(`Since:            ${fmtDate(state.firstRecordedAt, true)}`);

  lines.push("");
  lines.push(
    "Token counts are actual (from the API). The dollar figure is a rounded",
  );
  lines.push(
    `estimate of the frontier-model spend avoided — what these exact tokens would`,
  );
  lines.push(
    `have cost on ${baseline}, minus the real ZeroGPU cost. Set ZEROGPU_SAVINGS_MODEL`,
  );
  lines.push("to compare against another baseline model.");

  lines.push("");
  lines.push(CTA_REPORT);

  return lines.join("\n");
}
