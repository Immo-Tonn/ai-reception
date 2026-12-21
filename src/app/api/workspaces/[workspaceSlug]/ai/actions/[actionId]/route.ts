import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/server/auth/session";
import { toActionError } from "@/server/actions/result";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { isFeatureEnabled } from "@/lib/config/features";
import { createAiActionStore } from "@/server/ai/actions/store";
import { ActionRefused, resolveAiAction } from "@/server/ai/actions/resolve";
import { getRateLimiter } from "@/server/ratelimit";

/**
 * POST { decision: "confirm" | "reject" } — the user's answer to ONE confirmation card of the AI assistant.
 * This is the only place where a proposal becomes a change, and it does so through the normal appointment
 * service as the signed-in user. The card id is one-time: a second press answers "gone".
 */
export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

const STATUS: Record<string, number> = { unauthenticated: 401, forbidden: 403, not_found: 404, invalid_input: 400, unavailable: 503, limit_reached: 429, failed: 502 };
const bodySchema = z.object({ decision: z.enum(["confirm", "reject"]) }).strict();
const idSchema = z.string().uuid();

function fail(code: string) {
  return NextResponse.json({ error: code }, { status: STATUS[code] ?? 500, headers: PRIVATE_HEADERS });
}

function isSameOriginJson(request: NextRequest): boolean {
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return false;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? request.nextUrl.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ workspaceSlug: string; actionId: string }> }) {
  const { workspaceSlug, actionId } = await ctx.params;
  if (isDemoWorkspaceSlug(workspaceSlug)) return fail("unavailable");
  if (!isSameOriginJson(request)) return fail("forbidden");
  const id = idSchema.safeParse(actionId);
  let body: z.infer<typeof bodySchema>;
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!id.success || !parsed.success) return fail("invalid_input");
    body = parsed.data;
  } catch {
    return fail("invalid_input");
  }
  try {
    const session = await getSession(workspaceSlug);
    const outcome = await resolveAiAction(session, { id: id.data, decision: body.decision }, {
      featureEnabled: isFeatureEnabled("ai") && isFeatureEnabled("ai_actions"),
      store: createAiActionStore(),
      limiter: getRateLimiter(),
    });
    return NextResponse.json(outcome, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof ActionRefused) return fail(error.code);
    const code = toActionError(error);
    if (code === "unknown") console.error("[ai action] failed:", error instanceof Error ? error.name : "unknown");
    return fail(code === "unknown" ? "failed" : code);
  }
}
