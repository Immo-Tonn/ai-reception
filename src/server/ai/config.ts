/**
 * AI configuration, read from environment variables (never hardcoded).
 * Pure: takes the environment as a parameter so it is unit-testable.
 *
 *   OPENAI_API_KEY             required; without it the assistant is off
 *   OPENAI_MODEL               default "gpt-6-luna"
 *   AI_DISABLED=true           kill switch (assistant off immediately, no redeploy of code)
 *   AI_MONTHLY_BUDGET_USD      default 10; shared by ALL workspaces, calendar month (UTC)
 *   AI_PUBLIC_MONTHLY_BUDGET_USD  default 2; the part of the budget the CUSTOMER-facing assistant may use
 *   AI_PRICE_INPUT_PER_MTOK    default 0.10  (USD per 1M input tokens)
 *   AI_PRICE_OUTPUT_PER_MTOK   default 0.50  (USD per 1M output tokens)
 *   OPENAI_EU_RESIDENCY=true   EU data residency endpoint, prices +10%
 */
export interface AiConfig {
  apiKey: string;
  model: string;
  euResidency: boolean;
  monthlyBudgetUsd: number;
  /** Month budget of the customer-facing (public booking page) assistant; also bounded by `monthlyBudgetUsd`. */
  publicMonthlyBudgetUsd: number;
  priceInputPerMTok: number;
  priceOutputPerMTok: number;
}

export const DEFAULT_MODEL = "gpt-6-luna";
const DEFAULT_BUDGET_USD = 10;
const DEFAULT_PUBLIC_BUDGET_USD = 2;
const DEFAULT_PRICE_INPUT = 0.1;
const DEFAULT_PRICE_OUTPUT = 0.5;
export const EU_RESIDENCY_SURCHARGE = 1.1;

function positiveNumber(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

type Env = Record<string, string | undefined>;

export function isAiKillSwitchOn(env: Env = process.env): boolean {
  return (env.AI_DISABLED ?? "").trim().toLowerCase() === "true";
}

/** `null` = the assistant is off for the whole deployment (no key, or the kill switch). */
export function readAiConfig(env: Env = process.env): AiConfig | null {
  if (isAiKillSwitchOn(env)) return null;
  const apiKey = (env.OPENAI_API_KEY ?? "").trim();
  if (!apiKey) return null;
  return {
    apiKey,
    model: (env.OPENAI_MODEL ?? "").trim() || DEFAULT_MODEL,
    euResidency: (env.OPENAI_EU_RESIDENCY ?? "").trim().toLowerCase() === "true",
    monthlyBudgetUsd: positiveNumber(env.AI_MONTHLY_BUDGET_USD, DEFAULT_BUDGET_USD),
    publicMonthlyBudgetUsd: positiveNumber(env.AI_PUBLIC_MONTHLY_BUDGET_USD, DEFAULT_PUBLIC_BUDGET_USD),
    priceInputPerMTok: positiveNumber(env.AI_PRICE_INPUT_PER_MTOK, DEFAULT_PRICE_INPUT),
    priceOutputPerMTok: positiveNumber(env.AI_PRICE_OUTPUT_PER_MTOK, DEFAULT_PRICE_OUTPUT),
  };
}
