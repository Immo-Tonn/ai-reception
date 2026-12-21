import type { RateLimiter, RateLimitRule } from "@/server/ratelimit";

/** Request limits of the assistant. Each answered or attempted chat request counts once per rule. */
export const AI_RULES = {
  userMinute: { scope: "ai_chat_user", limit: 10, windowSeconds: 60 },
  userDay: { scope: "ai_chat_user_day", limit: 100, windowSeconds: 86_400 },
  workspaceDay: { scope: "ai_chat_workspace_day", limit: 300, windowSeconds: 86_400 },
} as const satisfies Record<string, RateLimitRule>;

/**
 * Customer-facing assistant (anonymous visitors): limited per IP, per business and for the whole
 * deployment per day, so bots cannot run up the bill. `global` is a ceiling over every business.
 */
export const AI_PUBLIC_RULES = {
  ipMinute: { scope: "ai_public_ip", limit: 8, windowSeconds: 60 },
  ipDay: { scope: "ai_public_ip_day", limit: 40, windowSeconds: 86_400 },
  workspaceDay: { scope: "ai_public_workspace_day", limit: 150, windowSeconds: 86_400 },
  globalDay: { scope: "ai_public_global_day", limit: 1_000, windowSeconds: 86_400 },
} as const satisfies Record<string, RateLimitRule>;

export type LimitCheck = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Checks the three limits in order; the first one that is full stops the check
 * (later counters are not touched). Throws if the limiter is unreachable
 * (fail closed: the caller must not run the model then).
 */
export async function checkAiLimits(limiter: RateLimiter, ids: { userId: string; workspaceId: string }): Promise<LimitCheck> {
  const user = `${ids.workspaceId}:${ids.userId}`;
  const checks: [RateLimitRule, string][] = [
    [AI_RULES.userMinute, user],
    [AI_RULES.userDay, user],
    [AI_RULES.workspaceDay, ids.workspaceId],
  ];
  for (const [rule, subject] of checks) {
    const decision = await limiter.hit(rule, subject);
    if (!decision.allowed) return { allowed: false, retryAfterSeconds: Math.max(1, decision.retryAfterSeconds) };
  }
  return { allowed: true };
}

/**
 * Same contract as `checkAiLimits`, for anonymous visitors of a public booking page. Two steps:
 * per IP before anything is read from the database, the shared counters once the business is known.
 */
export async function checkPublicAiIpLimits(limiter: RateLimiter, ip: string): Promise<LimitCheck> {
  return checkInOrder(limiter, [
    [AI_PUBLIC_RULES.ipMinute, ip],
    [AI_PUBLIC_RULES.ipDay, ip],
  ]);
}

export async function checkPublicAiSharedLimits(limiter: RateLimiter, workspaceId: string): Promise<LimitCheck> {
  return checkInOrder(limiter, [
    [AI_PUBLIC_RULES.workspaceDay, workspaceId],
    [AI_PUBLIC_RULES.globalDay, "all"],
  ]);
}

async function checkInOrder(limiter: RateLimiter, checks: [RateLimitRule, string][]): Promise<LimitCheck> {
  for (const [rule, subject] of checks) {
    const decision = await limiter.hit(rule, subject);
    if (!decision.allowed) return { allowed: false, retryAfterSeconds: Math.max(1, decision.retryAfterSeconds) };
  }
  return { allowed: true };
}
