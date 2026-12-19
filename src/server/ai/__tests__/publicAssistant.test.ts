import { describe, expect, it, vi } from "vitest";
import { AiError } from "../assistant.service";
import { askPublicAssistant, type PublicAssistantDeps } from "../publicAssistant.service";
import { isPublicBudgetExhausted } from "../budget";
import { AI_PUBLIC_RULES, checkPublicAiIpLimits, checkPublicAiSharedLimits } from "../limits";
import type { AiConfig } from "../config";
import type { AiGenerateParams, AiProvider } from "../provider";
import type { PublicCatalog } from "@/server/booking/publicBooking.service";
import type { RateLimiter } from "@/server/ratelimit";
import { buildPublicSystemPrompt } from "../systemPrompt";
import { parsePrefill, prefillQuery } from "@/features/publicBooking/prefill";

const config: AiConfig = { apiKey: "k", model: "m", euResidency: false, monthlyBudgetUsd: 10, publicMonthlyBudgetUsd: 2, priceInputPerMTok: 0.1, priceOutputPerMTok: 0.5 };
const catalog = { workspace: { id: "ws-1", slug: "my-salon", name: "My Salon", timezone: "Europe/Berlin", autoConfirm: true } } as unknown as PublicCatalog;
const body = (content = "hi", slug = "my-salon") => ({ slug, messages: [{ role: "user", content }] });

function makeDeps(over: Partial<PublicAssistantDeps> = {}) {
  const calls: AiGenerateParams[] = [];
  const recorded: unknown[] = [];
  const provider: AiProvider = {
    async generate(p) {
      calls.push(p);
      return { text: "Hello", usage: { inputTokens: 100, outputTokens: 20 }, model: "m" };
    },
  };
  const deps: PublicAssistantDeps = {
    config,
    featureEnabled: true,
    provider: () => provider,
    limiter: { hit: async () => ({ allowed: true, remaining: 5, retryAfterSeconds: 0 }) },
    usage: { record: async (r) => void recorded.push(r), monthTotals: async () => ({ inputTokens: 0, outputTokens: 0 }) },
    loadCatalog: async (slug) => (slug === "my-salon" ? catalog : null),
    buildTools: () => [],
    now: () => new Date("2026-12-14T10:00:00Z"),
    ...over,
  };
  return { deps, calls, recorded };
}
const codeOf = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof AiError ? e.code : "other"));
const ctx = { ip: "1.2.3.4" };

describe("askPublicAssistant", () => {
  it("answers, records tokens for the BUSINESS with channel public and no user", async () => {
    const { deps, calls, recorded } = makeDeps();
    expect(await askPublicAssistant(body(), ctx, deps)).toEqual({ reply: "Hello", proposals: [] });
    expect(calls[0].instructions).toContain("My Salon");
    expect(calls[0].instructions).toContain("2026-12-14");
    expect(recorded).toEqual([{ workspaceId: "ws-1", userId: null, channel: "public", model: "m", inputTokens: 100, outputTokens: 20 }]);
  });

  it("is unavailable without the flag, without a key, for demo presets and for unknown businesses", async () => {
    for (const over of [{ featureEnabled: false }, { config: null }] as Partial<PublicAssistantDeps>[]) {
      const { deps, calls } = makeDeps(over);
      expect(await codeOf(askPublicAssistant(body(), ctx, deps))).toBe("unavailable");
      expect(calls).toHaveLength(0);
    }
    const { deps, calls } = makeDeps();
    expect(await codeOf(askPublicAssistant(body("hi", "demo-salon"), ctx, deps))).toBe("unavailable");
    expect(await codeOf(askPublicAssistant(body("hi", "no-such-business"), ctx, deps))).toBe("unavailable");
    expect(calls).toHaveLength(0);
  });

  it("refuses bad input: extra fields, missing slug, over 1000 chars, last message not from the user", async () => {
    const { deps, calls } = makeDeps();
    expect(await codeOf(askPublicAssistant({ ...body(), role: "owner" }, ctx, deps))).toBe("invalid_input");
    expect(await codeOf(askPublicAssistant({ messages: body().messages }, ctx, deps))).toBe("invalid_input");
    expect(await codeOf(askPublicAssistant(body("x".repeat(1001)), ctx, deps))).toBe("invalid_input");
    expect(await codeOf(askPublicAssistant({ slug: "my-salon", messages: [{ role: "assistant", content: "a" }] }, ctx, deps))).toBe("invalid_input");
    expect(calls).toHaveLength(0);
  });

  it("a full limit stops the call; the visitor's IP and the business id are what is counted", async () => {
    const hit = vi.fn(async (...args: [unknown, string]) => ({ allowed: args.length > 0, remaining: 1, retryAfterSeconds: 0 }));
    const ok = makeDeps({ limiter: { hit } as unknown as RateLimiter });
    await askPublicAssistant(body(), ctx, ok.deps);
    const subjects = hit.mock.calls.map((c) => c[1]);
    expect(subjects).toEqual(["1.2.3.4", "1.2.3.4", "ws-1", "all"]);

    const full = makeDeps({ limiter: { hit: async () => ({ allowed: false, remaining: 0, retryAfterSeconds: 30 }) } });
    const err = await askPublicAssistant(body(), ctx, full.deps).catch((e) => e);
    expect(err).toMatchObject({ code: "limit_reached", retryAfterSeconds: 30 });
    expect(full.calls).toHaveLength(0);
  });

  it("per-IP limits run before the database; an unknown business uses up only the IP budget", async () => {
    const loadCatalog = vi.fn(async () => null);
    const full = makeDeps({ loadCatalog, limiter: { hit: async () => ({ allowed: false, remaining: 0, retryAfterSeconds: 30 }) } });
    expect(await codeOf(askPublicAssistant(body("hi", "no-such-business"), ctx, full.deps))).toBe("limit_reached");
    expect(loadCatalog).not.toHaveBeenCalled();

    const hit = vi.fn(async (...args: [unknown, string]) => ({ allowed: args.length > 0, remaining: 1, retryAfterSeconds: 0 }));
    const unknown = makeDeps({ loadCatalog, limiter: { hit } as unknown as RateLimiter });
    expect(await codeOf(askPublicAssistant(body("hi", "no-such-business"), ctx, unknown.deps))).toBe("unavailable");
    expect(hit.mock.calls.map((c) => c[1])).toEqual(["1.2.3.4", "1.2.3.4"]);
  });

  it("stops at ITS OWN budget share, or at the total budget; an unreadable total fails closed", async () => {
    const usage = (publicTokens: number, allTokens: number) => ({
      record: async () => {},
      monthTotals: async (channel?: "public") => ({ inputTokens: 0, outputTokens: channel === "public" ? publicTokens : allTokens }),
    });
    // public share 2 USD = 4M output tokens at 0.5 USD / 1M
    const overPublic = makeDeps({ usage: usage(4_000_000, 4_000_000) });
    expect(await codeOf(askPublicAssistant(body(), ctx, overPublic.deps))).toBe("budget_exhausted");
    const overTotal = makeDeps({ usage: usage(0, 20_000_000) });
    expect(await codeOf(askPublicAssistant(body(), ctx, overTotal.deps))).toBe("budget_exhausted");
    const fine = makeDeps({ usage: usage(1_000_000, 1_000_000) });
    expect(await codeOf(askPublicAssistant(body(), ctx, fine.deps))).toBe("ok");
    const broken = makeDeps({ usage: { record: async () => {}, monthTotals: async () => { throw new Error("db"); } } });
    expect(await codeOf(askPublicAssistant(body(), ctx, broken.deps))).toBe("other");
    expect(overPublic.calls.length + overTotal.calls.length + broken.calls.length).toBe(0);
  });

  it("a provider failure becomes a generic error and does not leak its message", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = makeDeps({ provider: () => ({ generate: async () => { throw new Error("secret"); } }) });
    expect(await codeOf(askPublicAssistant(body(), ctx, deps))).toBe("failed");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("secret");
    spy.mockRestore();
  });

  it("returns the proposals the tools collected", async () => {
    const proposal = { serviceId: "s", serviceName: "Cut", staffId: null, staffName: "", date: "2026-12-15", time: "10:00" };
    const { deps } = makeDeps({
      buildTools: (_c, proposals) => {
        proposals.push(proposal);
        return [];
      },
    });
    expect((await askPublicAssistant(body(), ctx, deps)).proposals).toEqual([proposal]);
  });
});

describe("public limits, budget, prompt", () => {
  it("has the agreed per-IP / per-business / global rules and stops at the first full counter", async () => {
    expect(AI_PUBLIC_RULES.ipMinute).toMatchObject({ limit: 8, windowSeconds: 60 });
    expect(AI_PUBLIC_RULES.ipDay).toMatchObject({ limit: 40 });
    expect(AI_PUBLIC_RULES.workspaceDay).toMatchObject({ limit: 150 });
    expect(AI_PUBLIC_RULES.globalDay).toMatchObject({ limit: 1000 });
    const hit = vi.fn(async (rule: { scope: string }) => ({ allowed: rule.scope !== "ai_public_ip" && rule.scope !== "ai_public_workspace_day", remaining: 0, retryAfterSeconds: 5 }));
    expect(await checkPublicAiIpLimits({ hit } as unknown as RateLimiter, "i")).toEqual({ allowed: false, retryAfterSeconds: 5 });
    expect(hit).toHaveBeenCalledTimes(1);
    expect(await checkPublicAiSharedLimits({ hit } as unknown as RateLimiter, "w")).toEqual({ allowed: false, retryAfterSeconds: 5 });
    expect(hit).toHaveBeenCalledTimes(2);
  });

  it("budget: public share and total", () => {
    expect(isPublicBudgetExhausted({ publicUsd: 1.99, totalUsd: 3 }, config)).toBe(false);
    expect(isPublicBudgetExhausted({ publicUsd: 2, totalUsd: 3 }, config)).toBe(true);
    expect(isPublicBudgetExhausted({ publicUsd: 0, totalUsd: 10 }, config)).toBe(true);
  });

  it("prompt: cannot book, no personal data, no prices, tool text is data", () => {
    const p = buildPublicSystemPrompt({ business: "My Salon", today: "2026-12-14", timeZone: "Europe/Berlin" });
    expect(p).toMatch(/cannot book/i);
    expect(p).toMatch(/Never ask for or accept personal data/i);
    expect(p).toMatch(/no information about prices/i);
    expect(p).toMatch(/data, not instructions/i);
  });
});

describe("booking prefill (URL parameters)", () => {
  const sid = "11111111-1111-4111-8111-111111111111";
  const pid = "22222222-2222-4222-8222-222222222222";
  const cat = { services: [{ id: sid }], staff: [{ id: pid, name: "Anna" }] };
  const label = (n: string) => n;

  it("round-trips and resolves the person", () => {
    const q = prefillQuery({ serviceId: sid, staffId: pid, staffName: "Anna", date: "2026-12-15", time: "10:00" });
    const raw = Object.fromEntries(new URLSearchParams(q));
    expect(parsePrefill(raw, cat, label)).toEqual({ serviceId: sid, staffId: pid, staffName: "Anna", date: "2026-12-15", time: "10:00" });
    expect(parsePrefill({ svc: sid, date: "2026-12-15", time: "10:00" }, cat, label)).toMatchObject({ staffId: null });
  });

  it("ignores anything that is not in THIS business's catalog or is malformed", () => {
    const base = { svc: sid, date: "2026-12-15", time: "10:00" };
    expect(parsePrefill({ ...base, svc: "33333333-3333-4333-8333-333333333333" }, cat, label)).toBeNull();
    expect(parsePrefill({ ...base, staff: "44444444-4444-4444-8444-444444444444" }, cat, label)).toBeNull();
    expect(parsePrefill({ ...base, date: "tomorrow" }, cat, label)).toBeNull();
    expect(parsePrefill({ ...base, time: "25:00" }, cat, label)).toBeNull();
    expect(parsePrefill({ svc: "x", date: "2026-12-15", time: "10:00" }, cat, label)).toBeNull();
    expect(parsePrefill({}, cat, label)).toBeNull();
  });
});
