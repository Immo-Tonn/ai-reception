import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/server/auth/session";
import { toActionError } from "@/server/actions/result";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { askAssistant, AiError, type AiErrorCode } from "@/server/ai/assistant.service";
import { productionAssistantDeps } from "@/server/ai/deps";

/**
 * POST — one turn of the AI assistant (it looks things up and may PROPOSE changes). Body: { messages: [{role, content}] }.
 * Answers { reply, actions } (actions = confirmation cards the assistant proposed; nothing is changed until the user confirms one). The workspace and the role come from the session only. Never
 * cached, nothing of the conversation is stored or logged. Demo workspaces, the
 * accountant role and a switched-off assistant never reach the model.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

const STATUS: Record<string, number> = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  invalid_input: 400,
  unavailable: 503,
  budget_exhausted: 503,
  limit_reached: 429,
  failed: 502,
};

function fail(code: string, extra: Record<string, string> = {}) {
  return NextResponse.json({ error: code }, { status: STATUS[code] ?? 500, headers: { ...PRIVATE_HEADERS, ...extra } });
}

/** Same-origin JSON only: another site cannot make the browser spend the user's AI quota. */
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

export async function POST(request: NextRequest, ctx: { params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await ctx.params;
  if (isDemoWorkspaceSlug(workspaceSlug)) return fail("unavailable");
  if (!isSameOriginJson(request)) return fail("forbidden");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("invalid_input");
  }
  try {
    const session = await getSession(workspaceSlug);
    const { reply, actions } = await askAssistant(session, body, productionAssistantDeps());
    return NextResponse.json({ reply, actions }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AiError) {
      const code: AiErrorCode = error.code;
      return fail(code, error.retryAfterSeconds ? { "Retry-After": String(error.retryAfterSeconds) } : {});
    }
    const code = toActionError(error);
    if (code === "unknown") console.error("[ai chat] failed:", error instanceof Error ? error.name : "unknown");
    return fail(code === "unknown" ? "failed" : code);
  }
}
