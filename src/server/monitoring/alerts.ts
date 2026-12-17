/**
 * "Something broke" alerts to the operator's Telegram chat: server errors,
 * browser errors (a button that does nothing) and resources blocked by the
 * security policy. Visits are never reported. Messages are scrubbed: no
 * e-mails, numbers, tokens, quoted values, query strings, IPs or user agents.
 */
import { getRateLimiter } from "@/server/ratelimit";

const SAME_PROBLEM = { scope: "alert_same", limit: 1, windowSeconds: 3600 };
const OVERALL = { scope: "alert_all", limit: 20, windowSeconds: 3600 };

/** Path segments safe to name; anything else (workspace slugs, tokens) is masked. */
const KNOWN_PAGES = new Set(["business", "client", "book", "login", "signup", "onboarding", "impressum", "datenschutz", "connect-calendar", "forgot-password", "reset-password", "embed-demo", "api"]);

/** Browser add-ons and harmless browser chatter are not our problem. */
const NOISE = /(chrome|moz|safari|safari-web)-extension|ResizeObserver loop|^Script error\.?$|AbortError/;

export function scrub(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1")
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[email]")
    .replace(/(["'])(?:(?!\1).){2,}\1/g, "$1…$1")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[token]")
    .replace(/\+?\d[\d\s()./-]{5,}\d/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

export function pageOf(path: unknown): string {
  const first = String(path ?? "").split(/[?#]/)[0].split("/")[1] ?? "";
  if (!first) return "/";
  return KNOWN_PAGES.has(first) ? `/${first}` : "/…";
}

/** Body sent by `components/layout/ErrorReporter`, or a browser's CSP report. `null` = not worth reporting. */
export function browserAlert(body: unknown): string | null {
  const data = body as { message?: unknown; page?: unknown; "csp-report"?: Record<string, unknown> } | null;
  const csp = data?.["csp-report"];
  if (csp && typeof csp === "object") {
    const rule = scrub(csp["effective-directive"] ?? csp["violated-directive"]).split(" ")[0];
    const raw = String(csp["blocked-uri"] ?? "");
    if (!rule || NOISE.test(raw)) return null;
    let blocked = scrub(raw);
    let page = "";
    try {
      blocked = new URL(raw).origin;
    } catch {
      // keywords such as "inline" or "eval"
    }
    try {
      page = pageOf(new URL(String(csp["document-uri"])).pathname);
    } catch {
      page = "";
    }
    return `⚠️ LiveTermin: браузер заблокировал ресурс\nПравило: ${rule}\nЧто: ${blocked || "—"}\nСтраница: ${page}`;
  }
  if (typeof data?.message !== "string" || NOISE.test(data.message)) return null;
  const message = scrub(data.message);
  return message ? `🔴 LiveTermin: ошибка в браузере\n${message}\nСтраница: ${pageOf(data.page)}` : null;
}

export function serverAlert(error: unknown, where: string): string {
  const name = error instanceof Error ? error.name : "Error";
  const message = scrub(error instanceof Error ? error.message : String(error));
  return `🔴 LiveTermin: ошибка на сервере\n${name}: ${message}\nГде: ${scrub(where) || "—"}`;
}

/** `false` when Telegram is not configured or refused the message. Never throws. */
export async function sendToTelegram(
  text: string,
  env: Record<string, string | undefined> = process.env,
  send: typeof fetch = fetch,
): Promise<boolean> {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return false;
  try {
    const response = await send(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false; // the error text could contain the token: do not log it
  }
}

export function alertsConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

/** Sends once per hour per distinct problem, 20 per hour in total. Never throws. */
export async function notify(text: string): Promise<void> {
  if (!alertsConfigured()) return;
  try {
    const limiter = getRateLimiter();
    if (!(await limiter.hit(SAME_PROBLEM, text)).allowed) return;
    if (!(await limiter.hit(OVERALL, "all")).allowed) return;
    await sendToTelegram(text);
  } catch {
    // limiter unavailable: stay silent rather than flood the chat
  }
}
