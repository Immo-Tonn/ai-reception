import { NextResponse, type NextRequest } from "next/server";
import { AiError } from "@/server/ai/assistant.service";
import { productionPublicAssistantDeps } from "@/server/ai/deps";
import { askPublicAssistant } from "@/server/ai/publicAssistant.service";
import { clientIpFromHeaders } from "@/server/ratelimit/rateLimiter";

/**
 * POST — one turn of the customer-facing assistant on a public booking page.
 * Body: { slug, messages: [{role, content}] } -> { reply, proposals }. Anonymous.
 * Never cached; the conversation is not stored or logged. The assistant reads only the
 * business's public catalog and books nothing (it proposes a pre-filled booking form).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

const STATUS: Record<string, number> = { invalid_input: 400, forbidden: 403, unavailable: 503, budget_exhausted: 503, limit_reached: 429, failed: 502 };

function fail(code: string, extra: Record<string, string> = {}) {
  return NextResponse.json({ error: code }, { status: STATUS[code] ?? 500, headers: { ...HEADERS, ...extra } });
}

/** Same-origin JSON only: another website cannot make visitors' browsers spend this assistant's budget. */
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

export async function POST(request: NextRequest) {
  if (!isSameOriginJson(request)) return fail("forbidden");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("invalid_input");
  }
  try {
    const ip = clientIpFromHeaders((name) => request.headers.get(name));
    const { reply, proposals } = await askPublicAssistant(body, { ip }, productionPublicAssistantDeps());
    return NextResponse.json({ reply, proposals }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof AiError) return fail(error.code, error.retryAfterSeconds ? { "Retry-After": String(error.retryAfterSeconds) } : {});
    console.error("[ai public chat] failed:", error instanceof Error ? error.name : "unknown");
    return fail("failed");
  }
}
