import { getRateLimiter } from "@/server/ratelimit";
import { clientIpFromHeaders } from "@/server/ratelimit/rateLimiter";
import { alertsConfigured, browserAlert, notify } from "@/server/monitoring/alerts";

const MAX_BODY = 8 * 1024;
const PER_IP = { scope: "error_report_ip", limit: 3, windowSeconds: 3600 };

/**
 * Receives browser errors and CSP reports. Public and anonymous by nature, so:
 * small bodies only, strict parsing, rate limits (fail closed) and always the
 * same empty answer.
 */
export async function POST(request: Request) {
  const done = new Response(null, { status: 204 });
  if (!alertsConfigured()) return done;
  try {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return done;
    const text = await request.text();
    if (text.length > MAX_BODY) return done;
    const alert = browserAlert(JSON.parse(text));
    if (!alert) return done;
    const ip = clientIpFromHeaders((name) => request.headers.get(name));
    if ((await getRateLimiter().hit(PER_IP, ip)).allowed) await notify(alert, "browser");
  } catch {
    // Broken input or an unavailable limiter: drop the report.
  }
  return done;
}
