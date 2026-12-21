import "server-only";
import { headers } from "next/headers";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { clientIpFromHeaders, getRateLimiter, type RateLimiter, type RateLimitRule } from "@/server/ratelimit";

/**
 * Brute-force protection for password sign-in, sign-up and password reset (business and client).
 *
 * Supabase Auth has its own limits, but every request reaches it from the
 * Vercel servers, so it sees the same few addresses for all users: its per-IP
 * limit either never triggers for one attacker or blocks everyone at once.
 * These limits use the real client address (and, for sign-in and reset, the e-mail),
 * stored only as HMAC by the PostgreSQL limiter.
 *
 * Fail OPEN when the limiter itself is unavailable (no service-role key,
 * database hiccup): Supabase's limits still apply, and an infrastructure
 * problem must not lock every user out.
 */
export const AUTH_RATE_LIMITS = {
  signInIp: { scope: "auth_sign_in_ip", limit: 30, windowSeconds: 10 * 60 },
  signInIpEmail: { scope: "auth_sign_in_ip_email", limit: 10, windowSeconds: 15 * 60 },
  signInEmail: { scope: "auth_sign_in_email", limit: 100, windowSeconds: 15 * 60 },
  signUpIp: { scope: "auth_sign_up_ip", limit: 10, windowSeconds: 60 * 60 },
  /** "Continue with Google" clicks: a separate, milder budget (people retry, and share mobile addresses). */
  googleStartIp: { scope: "auth_google_start_ip", limit: 30, windowSeconds: 10 * 60 },
  /** Reset codes sent: every request can send an e-mail, so the per-address budget is small. */
  resetRequestIp: { scope: "auth_reset_request_ip", limit: 15, windowSeconds: 60 * 60 },
  resetRequestIpEmail: { scope: "auth_reset_request_ip_email", limit: 5, windowSeconds: 60 * 60 },
  resetRequestEmail: { scope: "auth_reset_request_email", limit: 20, windowSeconds: 60 * 60 },
  /** Reset codes typed in: stops guessing the code. */
  resetVerifyIp: { scope: "auth_reset_verify_ip", limit: 30, windowSeconds: 10 * 60 },
  resetVerifyIpEmail: { scope: "auth_reset_verify_ip_email", limit: 10, windowSeconds: 15 * 60 },
  resetVerifyEmail: { scope: "auth_reset_verify_email", limit: 50, windowSeconds: 15 * 60 },
} satisfies Record<string, RateLimitRule>;

export type AuthAttempt =
  | { kind: "sign_in" | "reset_request" | "reset_verify"; email: string }
  | { kind: "sign_up" }
  | { kind: "google_start" };

/**
 * [address, address + e-mail, e-mail], counted whether or not the e-mail has an account. The strict
 * limit is per address AND e-mail, so one attacker cannot lock somebody else out; the much higher
 * e-mail limit only stops guessing spread over many addresses.
 */
const IP_AND_EMAIL_RULES = {
  sign_in: [AUTH_RATE_LIMITS.signInIp, AUTH_RATE_LIMITS.signInIpEmail, AUTH_RATE_LIMITS.signInEmail],
  reset_request: [AUTH_RATE_LIMITS.resetRequestIp, AUTH_RATE_LIMITS.resetRequestIpEmail, AUTH_RATE_LIMITS.resetRequestEmail],
  reset_verify: [AUTH_RATE_LIMITS.resetVerifyIp, AUTH_RATE_LIMITS.resetVerifyIpEmail, AUTH_RATE_LIMITS.resetVerifyEmail],
} as const;

/** Pure decision for a given limiter and client address (unit-tested). */
export async function checkAuthAttempt(limiter: RateLimiter, ip: string, attempt: AuthAttempt): Promise<boolean> {
  try {
    if (attempt.kind === "sign_up") return (await limiter.hit(AUTH_RATE_LIMITS.signUpIp, ip)).allowed;
    if (attempt.kind === "google_start") return (await limiter.hit(AUTH_RATE_LIMITS.googleStartIp, ip)).allowed;
    const [ipRule, ipEmailRule, emailRule] = IP_AND_EMAIL_RULES[attempt.kind];
    const email = attempt.email.trim().toLowerCase();
    // In order, stopping at the first full counter: a blocked address must not use up the e-mail's budget.
    return (
      (await limiter.hit(ipRule, ip)).allowed &&
      (await limiter.hit(ipEmailRule, `${ip}|${email}`)).allowed &&
      (await limiter.hit(emailRule, email)).allowed
    );
  } catch (error) {
    console.error("[auth rate limit] limiter unavailable:", error instanceof Error ? error.name : "unknown");
    return true;
  }
}

/** For Server Actions: false = answer "rate_limited" without calling Supabase Auth. */
export async function authAttemptAllowed(attempt: AuthAttempt): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  let limiter: RateLimiter;
  try {
    limiter = getRateLimiter();
  } catch (error) {
    console.error("[auth rate limit] limiter not configured:", error instanceof Error ? error.name : "unknown");
    return true;
  }
  const h = await headers();
  return checkAuthAttempt(limiter, clientIpFromHeaders((n) => h.get(n)), attempt);
}
