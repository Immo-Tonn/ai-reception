import { EU_RESIDENCY_SURCHARGE, type AiConfig } from "./config";

export interface TokenTotals {
  inputTokens: number;
  outputTokens: number;
}

/** USD cost of the given tokens at the configured prices (+10% with EU residency). */
export function costUsd(tokens: TokenTotals, config: Pick<AiConfig, "priceInputPerMTok" | "priceOutputPerMTok" | "euResidency">): number {
  const base =
    (tokens.inputTokens / 1_000_000) * config.priceInputPerMTok +
    (tokens.outputTokens / 1_000_000) * config.priceOutputPerMTok;
  return config.euResidency ? base * EU_RESIDENCY_SURCHARGE : base;
}

/** The month budget is used up once the spend reaches it (>=). */
export function isBudgetExhausted(spentUsd: number, config: Pick<AiConfig, "monthlyBudgetUsd">): boolean {
  return spentUsd >= config.monthlyBudgetUsd;
}

/** The public assistant stops at ITS share of the budget, and never beyond the total one. */
export function isPublicBudgetExhausted(
  spent: { publicUsd: number; totalUsd: number },
  config: Pick<AiConfig, "monthlyBudgetUsd" | "publicMonthlyBudgetUsd">,
): boolean {
  return spent.publicUsd >= config.publicMonthlyBudgetUsd || spent.totalUsd >= config.monthlyBudgetUsd;
}
