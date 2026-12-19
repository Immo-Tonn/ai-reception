import { findWorkspaceConfig } from "@/features/workspace/registry";
import { resolveToday } from "@/lib/time/zonedTime";
import type { RateLimiter } from "@/server/ratelimit";
import type { PublicCatalog } from "@/server/booking/publicBooking.service";
import { publicAiChatSchema, AI_MAX_HISTORY_MESSAGES } from "@/server/validation/aiChat.schema";
import { AiError, MAX_OUTPUT_TOKENS, MAX_TOOL_STEPS } from "./assistant.service";
import { costUsd, isPublicBudgetExhausted } from "./budget";
import type { AiConfig } from "./config";
import { checkPublicAiIpLimits, checkPublicAiSharedLimits } from "./limits";
import type { AiProvider, AiTool } from "./provider";
import { buildPublicSystemPrompt } from "./systemPrompt";
import type { BookingProposal } from "./tools/publicTools";
import type { AiUsageStore } from "./usage";

const TIMEOUT_MS = 30_000;

export interface PublicAssistantDeps {
  config: AiConfig | null;
  /** Product flag "ai_public". */
  featureEnabled: boolean;
  provider: () => AiProvider;
  limiter: RateLimiter;
  usage: AiUsageStore;
  /** The business's public catalog; `null` = unknown business (or public booking is off). */
  loadCatalog(slug: string): Promise<PublicCatalog | null>;
  buildTools(catalog: PublicCatalog, proposals: BookingProposal[]): AiTool[];
  now?: () => Date;
}

/**
 * One turn of the customer-facing assistant. The caller is ANONYMOUS: nothing in the request
 * is trusted except the shape; the business is named by its public slug and its public catalog
 * is all the model can read. Gates, in order: availability (flag, key, demo) -> input -> per-IP
 * limits -> business exists -> per-business / global limits -> own monthly budget -> model.
 */
export async function askPublicAssistant(
  rawInput: unknown,
  ctx: { ip: string },
  deps: PublicAssistantDeps,
): Promise<{ reply: string; proposals: BookingProposal[] }> {
  const { config } = deps;
  if (!deps.featureEnabled || !config) throw new AiError("unavailable");

  const parsed = publicAiChatSchema.safeParse(rawInput);
  if (!parsed.success) throw new AiError("invalid_input");
  const { slug } = parsed.data;
  if (findWorkspaceConfig(slug)) throw new AiError("unavailable"); // demo presets have no backend
  const messages = parsed.data.messages.slice(-AI_MAX_HISTORY_MESSAGES);
  while (messages.length > 0 && messages[0].role !== "user") messages.shift();
  if (messages.length === 0) throw new AiError("invalid_input");

  // Per-IP limits first: an unknown slug must not be a free way to hit the database.
  const ipLimit = await checkPublicAiIpLimits(deps.limiter, ctx.ip);
  if (!ipLimit.allowed) throw new AiError("limit_reached", ipLimit.retryAfterSeconds);
  const catalog = await deps.loadCatalog(slug);
  if (!catalog) throw new AiError("unavailable");
  const limit = await checkPublicAiSharedLimits(deps.limiter, catalog.workspace.id);
  if (!limit.allowed) throw new AiError("limit_reached", limit.retryAfterSeconds);

  // Fail closed: an unreadable total means no model call.
  const [publicTotals, allTotals] = await Promise.all([deps.usage.monthTotals("public"), deps.usage.monthTotals()]);
  if (isPublicBudgetExhausted({ publicUsd: costUsd(publicTotals, config), totalUsd: costUsd(allTotals, config) }, config)) {
    throw new AiError("budget_exhausted");
  }

  const proposals: BookingProposal[] = [];
  const now = (deps.now ?? (() => new Date()))();
  let result;
  try {
    result = await deps.provider().generate({
      instructions: buildPublicSystemPrompt({
        business: catalog.workspace.name,
        today: resolveToday(now, catalog.workspace.timezone),
        timeZone: catalog.workspace.timezone,
      }),
      messages,
      tools: deps.buildTools(catalog, proposals),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxSteps: MAX_TOOL_STEPS + 2, // look up service -> dates -> times -> propose, then answer
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error("[ai public] provider call failed:", error instanceof Error ? error.name : "unknown");
    throw new AiError("failed");
  }

  try {
    await deps.usage.record({
      workspaceId: catalog.workspace.id,
      userId: null,
      channel: "public",
      model: result.model,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
    });
  } catch {
    console.error("[ai public] usage not recorded");
  }

  const reply = result.text.trim();
  if (!reply) throw new AiError("failed");
  return { reply, proposals };
}
