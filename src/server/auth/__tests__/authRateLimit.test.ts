import { describe, expect, it } from "vitest";
import { createMemoryRateLimiter } from "@/server/ratelimit/memoryRateLimiter";
import type { RateLimiter } from "@/server/ratelimit/rateLimiter";
import { AUTH_RATE_LIMITS, checkAuthAttempt } from "../authRateLimit";

const signIn = (email: string) => ({ kind: "sign_in" as const, email });

describe("auth brute-force limits", () => {
  it("blocks the 11th sign-in for one e-mail from one address, without locking the owner out elsewhere", async () => {
    const limiter = createMemoryRateLimiter(() => 0);
    for (let i = 0; i < AUTH_RATE_LIMITS.signInIpEmail.limit; i++) {
      expect(await checkAuthAttempt(limiter, "10.0.0.1", signIn("Owner@Example.test"))).toBe(true);
    }
    // Same address, different case / spaces: still the same account. Keeps being refused.
    for (let i = 0; i < 150; i++) expect(await checkAuthAttempt(limiter, "10.0.0.1", signIn(" owner@example.test "))).toBe(false);
    // The owner signs in from another address; another account is not affected.
    expect(await checkAuthAttempt(limiter, "10.0.1.1", signIn("owner@example.test"))).toBe(true);
    expect(await checkAuthAttempt(limiter, "10.0.0.2", signIn("someone@example.test"))).toBe(true);
  });

  it("still stops guessing one account from many addresses, at a much higher limit", async () => {
    const limiter = createMemoryRateLimiter(() => 0);
    for (let i = 0; i < AUTH_RATE_LIMITS.signInEmail.limit; i++) {
      expect(await checkAuthAttempt(limiter, `10.0.0.${i}`, signIn("owner@example.test"))).toBe(true);
    }
    expect(await checkAuthAttempt(limiter, "10.0.1.1", signIn("owner@example.test"))).toBe(false);
    expect(AUTH_RATE_LIMITS.signInEmail.limit).toBeGreaterThanOrEqual(10 * AUTH_RATE_LIMITS.signInIpEmail.limit);
  });

  it("blocks one address that tries many accounts", async () => {
    const limiter = createMemoryRateLimiter(() => 0);
    for (let i = 0; i < AUTH_RATE_LIMITS.signInIp.limit; i++) {
      expect(await checkAuthAttempt(limiter, "203.0.113.7", signIn(`user${i}@example.test`))).toBe(true);
    }
    expect(await checkAuthAttempt(limiter, "203.0.113.7", signIn("next@example.test"))).toBe(false);
    expect(await checkAuthAttempt(limiter, "203.0.113.8", signIn("next@example.test"))).toBe(true);
  });

  it("limits sign-ups per address per hour, and the window resets", async () => {
    let now = 0;
    const limiter = createMemoryRateLimiter(() => now);
    for (let i = 0; i < AUTH_RATE_LIMITS.signUpIp.limit; i++) {
      expect(await checkAuthAttempt(limiter, "198.51.100.1", { kind: "sign_up" })).toBe(true);
    }
    expect(await checkAuthAttempt(limiter, "198.51.100.1", { kind: "sign_up" })).toBe(false);
    now += AUTH_RATE_LIMITS.signUpIp.windowSeconds * 1000 + 1;
    expect(await checkAuthAttempt(limiter, "198.51.100.1", { kind: "sign_up" })).toBe(true);
  });

  it("Google start has its own milder budget and does not use up the sign-up budget", async () => {
    const limiter = createMemoryRateLimiter(() => 0);
    for (let i = 0; i < AUTH_RATE_LIMITS.googleStartIp.limit; i++) {
      expect(await checkAuthAttempt(limiter, "203.0.113.50", { kind: "google_start" })).toBe(true);
    }
    expect(await checkAuthAttempt(limiter, "203.0.113.50", { kind: "google_start" })).toBe(false);
    expect(await checkAuthAttempt(limiter, "203.0.113.50", { kind: "sign_up" })).toBe(true);
    expect(AUTH_RATE_LIMITS.googleStartIp.limit).toBeGreaterThan(AUTH_RATE_LIMITS.signUpIp.limit);
  });

  it("password reset: requesting and checking codes have separate budgets, by e-mail and by address", async () => {
    for (const [kind, ipEmailRule, emailRule, ipRule] of [
      ["reset_request", AUTH_RATE_LIMITS.resetRequestIpEmail, AUTH_RATE_LIMITS.resetRequestEmail, AUTH_RATE_LIMITS.resetRequestIp],
      ["reset_verify", AUTH_RATE_LIMITS.resetVerifyIpEmail, AUTH_RATE_LIMITS.resetVerifyEmail, AUTH_RATE_LIMITS.resetVerifyIp],
    ] as const) {
      const limiter = createMemoryRateLimiter(() => 0);
      const other = kind === "reset_request" ? "reset_verify" : "reset_request";
      for (let i = 0; i < ipEmailRule.limit; i++) {
        expect(await checkAuthAttempt(limiter, "10.0.2.1", { kind, email: "a@example.test" })).toBe(true);
      }
      expect(await checkAuthAttempt(limiter, "10.0.2.1", { kind, email: "a@example.test" })).toBe(false);
      for (let i = ipEmailRule.limit; i < emailRule.limit; i++) {
        expect(await checkAuthAttempt(limiter, `10.0.0.${i}`, { kind, email: "a@example.test" })).toBe(true);
      }
      expect(await checkAuthAttempt(limiter, "10.0.1.1", { kind, email: "A@example.test" })).toBe(false);
      expect(await checkAuthAttempt(limiter, "10.0.1.1", { kind: other, email: "a@example.test" })).toBe(true);
      expect(await checkAuthAttempt(limiter, "10.0.1.1", signIn("a@example.test"))).toBe(true);

      for (let i = 0; i < ipRule.limit; i++) {
        expect(await checkAuthAttempt(limiter, "203.0.113.9", { kind, email: `user${i}@example.test` })).toBe(true);
      }
      expect(await checkAuthAttempt(limiter, "203.0.113.9", { kind, email: "next@example.test" })).toBe(false);
    }
  });

  it("fails open when the limiter itself is down (Supabase limits still apply)", async () => {
    const broken: RateLimiter = { hit: async () => { throw new Error("rate limiter unavailable"); } };
    expect(await checkAuthAttempt(broken, "192.0.2.1", signIn("a@example.test"))).toBe(true);
    expect(await checkAuthAttempt(broken, "192.0.2.1", { kind: "sign_up" })).toBe(true);
  });
});
