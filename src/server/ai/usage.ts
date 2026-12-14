import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TokenTotals } from "./budget";

export interface AiUsageRow {
  workspaceId: string;
  /** `null` for the anonymous customer-facing assistant. */
  userId: string | null;
  /** Default "staff". "public" needs migration 0036 (column `channel`). */
  channel?: "staff" | "public";
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/** The usage ledger (migration 0035). Token counts only — never message text. */
export interface AiUsageStore {
  record(row: AiUsageRow): Promise<void>;
  /** Tokens of the current calendar month (UTC) over ALL workspaces; with "public": only the customer-facing assistant (0036). */
  monthTotals(channel?: "public"): Promise<TokenTotals>;
}

const MAX_TOKENS = 5_000_000;
const clamp = (n: number) => Math.min(MAX_TOKENS, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)));

/**
 * Production ledger. THE only place that inserts into ai_usage, with the service
 * role: signed-in users have no insert privilege (a member must not be able to
 * fake usage and exhaust the shared budget). The caller has already verified the
 * session and the membership (getSession); the month total comes from a
 * service-role-only SECURITY DEFINER function.
 */
export function createAiUsageStore(): AiUsageStore {
  return {
    async record(row) {
      const { error } = await createSupabaseAdminClient()
        .from("ai_usage")
        .insert({
          workspace_id: row.workspaceId,
          user_id: row.userId,
          model: row.model.slice(0, 100),
          input_tokens: clamp(row.inputTokens),
          output_tokens: clamp(row.outputTokens),
          // Only sent for the public assistant, so the staff assistant keeps working before 0036 is applied.
          ...(row.channel === "public" ? { channel: "public" } : {}),
        });
      if (error) throw new Error("ai_usage insert failed");
    },
    async monthTotals(channel) {
      const admin = createSupabaseAdminClient();
      const { data, error } = channel
        ? await admin.rpc("ai_usage_month_totals_by_channel", { p_channel: channel })
        : await admin.rpc("ai_usage_month_totals");
      const row = Array.isArray(data) ? data[0] : data;
      if (error || !row) throw new Error("ai_usage totals unavailable");
      return { inputTokens: Number(row.input_tokens), outputTokens: Number(row.output_tokens) };
    },
  };
}
