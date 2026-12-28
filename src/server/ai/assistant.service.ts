import type { Session } from "@/server/auth/session";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import type { RateLimiter } from "@/server/ratelimit";
import { aiChatSchema, AI_MAX_HISTORY_MESSAGES } from "@/server/validation/aiChat.schema";
import { costUsd, isBudgetExhausted } from "./budget";
import type { AiConfig } from "./config";
import { checkAiLimits } from "./limits";
import type { ActionCard } from "./actions/types";
import type { AiProvider, AiTool } from "./provider";
import { buildSystemPrompt } from "./systemPrompt";
import type { AiUsageStore } from "./usage";

export type AiErrorCode = "unavailable" | "forbidden" | "invalid_input" | "limit_reached" | "budget_exhausted" | "failed";

export class AiError extends Error {
  constructor(
    public code: AiErrorCode,
    public retryAfterSeconds?: number,
  ) {
    super(code);
    this.name = "AiError";
  }
}

export const MAX_OUTPUT_TOKENS = 600;
export const MAX_TOOL_STEPS = 3;
/** Booking needs: slots list, slots for the service, (client), propose. */
export const MAX_TOOL_STEPS_WITH_ACTIONS = 6;
const TIMEOUT_MS = 30_000;

export interface AssistantDeps {
  /** `null` = no key / kill switch. */
  config: AiConfig | null;
  /** Product flag "ai" of this deployment. */
  featureEnabled: boolean;
  provider: () => AiProvider;
  limiter: RateLimiter;
  usage: AiUsageStore;
  /** `onCard`: called with each confirmation card a proposal tool made (only when `actionsEnabled`). */
  buildTools(session: Session, onCard: (card: ActionCard) => void): AiTool[];
  /** Flag "ai_actions": the assistant may propose bookings, moves and cancellations (the user still confirms). */
  actionsEnabled?: boolean;
  context(session: Session): Promise<{ today: string; timeZone: string | null }>;
}

/**
 * One assistant turn. The workspace and the role come ONLY from `session`
 * (getSession(workspaceSlug)); nothing in the request body can change them.
 * Order of the gates: availability (flag, key, demo) -> role -> input -> limits
 * -> monthly budget -> model. Read-only: the tools cannot change data.
 */
export async function askAssistant(session: Session, rawInput: unknown, deps: AssistantDeps): Promise<{ reply: string; actions: ActionCard[] }> {
  const { config } = deps;
  if (!deps.featureEnabled || !config || isDemoWorkspaceSlug(session.workspaceId)) throw new AiError("unavailable");
  if (session.role === "accountant") throw new AiError("forbidden");

  const parsed = aiChatSchema.safeParse(rawInput);
  if (!parsed.success) throw new AiError("invalid_input");
  const messages = parsed.data.messages.slice(-AI_MAX_HISTORY_MESSAGES);
  while (messages.length > 0 && messages[0].role !== "user") messages.shift();
  if (messages.length === 0) throw new AiError("invalid_input");

  const limit = await checkAiLimits(deps.limiter, { userId: session.userId, workspaceId: session.workspaceId });
  if (!limit.allowed) throw new AiError("limit_reached", limit.retryAfterSeconds);

  // Fail closed: if the month total cannot be read, the model is not called.
  const spent = costUsd(await deps.usage.monthTotals(), config);
  if (isBudgetExhausted(spent, config)) throw new AiError("budget_exhausted");

  const ctx = await deps.context(session);
  const actions: ActionCard[] = [];
  const actionsEnabled = deps.actionsEnabled === true;
  let result;
  try {
    result = await deps.provider().generate({
      instructions: buildSystemPrompt({ ...ctx, actions: actionsEnabled }),
      messages,
      tools: deps.buildTools(session, (card) => actions.push(card)),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxSteps: actionsEnabled ? MAX_TOOL_STEPS_WITH_ACTIONS : MAX_TOOL_STEPS,
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // Server log: error class only — never the message, the prompt or any data.
    console.error("[ai] provider call failed:", error instanceof Error ? error.name : "unknown");
    throw new AiError("failed");
  }

  try {
    await deps.usage.record({
      workspaceId: session.workspaceId,
      userId: session.userId,
      model: result.model,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
    });
  } catch {
    console.error("[ai] usage not recorded");
  }

  const reply = result.text.trim();
  if (!reply) throw new AiError("failed");
  return { reply, actions };
}
