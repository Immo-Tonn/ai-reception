import type { NotificationProvider } from "@/features/notifications/NotificationProvider";
import type { NotificationSendResult } from "@/features/notifications/types";

export interface MailConfig {
  apiKey: string;
  /** "LiveTermin <termine@example.com>": an address of a domain verified in Resend. */
  from: string;
}

/** Both variables are needed: without them no booking e-mail is sent and nothing else changes. */
export function readMailConfig(env: Record<string, string | undefined> = process.env): MailConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.BOOKING_EMAIL_FROM?.trim();
  return apiKey && from ? { apiKey, from } : null;
}

const RETRY_AFTER_MS = 1500;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Resend over its HTTP API. One retry (network error, 429, 5xx) with the same idempotency key, so a
 * retry can never deliver twice. Returns `null` or an error code: no address, text or key.
 */
export async function sendWithResend(
  config: MailConfig,
  message: { to: string; subject?: string; html?: string; text: string; replyTo?: string },
  idempotencyKey: string,
  send: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = sleep,
): Promise<string | null> {
  let error = "mail_unknown";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await wait(RETRY_AFTER_MS);
    try {
      const response = await send("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          from: config.from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return null;
      error = `mail_http_${response.status}`;
      if (response.status !== 429 && response.status < 500) break;
    } catch {
      error = "mail_network";
    }
  }
  return error;
}

export function createResendProvider(config: MailConfig, send: typeof fetch = fetch, wait: (ms: number) => Promise<void> = sleep): NotificationProvider {
  return {
    channel: "EMAIL",
    async send(message): Promise<NotificationSendResult> {
      const error = await sendWithResend(config, message, crypto.randomUUID(), send, wait);
      return error ? { channel: "EMAIL", ok: false, delivered: false, error } : { channel: "EMAIL", ok: true, delivered: true };
    },
  };
}
