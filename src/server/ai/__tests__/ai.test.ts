import { describe, expect, it, vi } from "vitest";
import { AiError, askAssistant, MAX_OUTPUT_TOKENS, MAX_TOOL_STEPS, type AssistantDeps } from "../assistant.service";
import { costUsd, isBudgetExhausted } from "../budget";
import { readAiConfig, type AiConfig } from "../config";
import { AI_RULES, checkAiLimits } from "../limits";
import type { AiGenerateParams, AiProvider } from "../provider";
import { buildSystemPrompt } from "../systemPrompt";
import type { Session } from "@/server/auth/session";
import type { RateLimiter } from "@/server/ratelimit";

const config: AiConfig = { apiKey: "k", model: "m", euResidency: false, monthlyBudgetUsd: 10, publicMonthlyBudgetUsd: 2, priceInputPerMTok: 0.1, priceOutputPerMTok: 0.5 };
const session: Session = { userId: "u1", workspaceId: "11111111-1111-4111-8111-111111111111", role: "owner" };
const userMsg = (content: string) => ({ role: "user" as const, content });

function makeDeps(over: Partial<AssistantDeps> = {}) {
  const calls: AiGenerateParams[] = [];
  const recorded: unknown[] = [];
  const provider: AiProvider = {
    async generate(p) {
      calls.push(p);
      return { text: "Hello", usage: { inputTokens: 100, outputTokens: 20 }, model: "m" };
    },
  };
  const limiter: RateLimiter = { hit: async () => ({ allowed: true, remaining: 5, retryAfterSeconds: 0 }) };
  const deps: AssistantDeps = {
    config,
    featureEnabled: true,
    provider: () => provider,
    limiter,
    usage: { record: async (r) => void recorded.push(r), monthTotals: async () => ({ inputTokens: 0, outputTokens: 0 }) },
    buildTools: () => [],
    context: async () => ({ today: "2026-12-02", timeZone: "Europe/Berlin" }),
    ...over,
  };
  return { deps, calls, recorded };
}
const codeOf = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof AiError ? e.code : "other"));

describe("askAssistant — gates", () => {
  it("answers and records token usage (no text) for the session's workspace and user", async () => {
    const { deps, calls, recorded } = makeDeps();
    expect(await askAssistant(session, { messages: [userMsg("hi")] }, deps)).toEqual({ reply: "Hello", actions: [] });
    expect(calls[0].maxOutputTokens).toBe(MAX_OUTPUT_TOKENS);
    expect(calls[0].maxSteps).toBe(MAX_TOOL_STEPS);
    expect(MAX_OUTPUT_TOKENS).toBe(600);
    expect(MAX_TOOL_STEPS).toBe(3);
    expect(recorded).toEqual([{ workspaceId: session.workspaceId, userId: "u1", model: "m", inputTokens: 100, outputTokens: 20 }]);
  });

  it("the request body cannot choose the workspace or the role", async () => {
    const { deps } = makeDeps();
    expect(await codeOf(askAssistant(session, { messages: [userMsg("hi")], workspaceId: "other", role: "owner" }, deps))).toBe("invalid_input");
  });

  it("demo workspaces, a switched-off flag, a missing key and the kill switch never reach the model", async () => {
    for (const over of [{ featureEnabled: false }, { config: null }] as Partial<AssistantDeps>[]) {
      const { deps, calls } = makeDeps(over);
      expect(await codeOf(askAssistant(session, { messages: [userMsg("hi")] }, deps))).toBe("unavailable");
      expect(calls).toHaveLength(0);
    }
    const { deps, calls } = makeDeps();
    expect(await codeOf(askAssistant({ ...session, workspaceId: "demo-salon" }, { messages: [userMsg("hi")] }, deps))).toBe("unavailable");
    expect(calls).toHaveLength(0);
  });

  it("the accountant role is refused", async () => {
    const { deps, calls } = makeDeps();
    expect(await codeOf(askAssistant({ ...session, role: "accountant" }, { messages: [userMsg("hi")] }, deps))).toBe("forbidden");
    expect(calls).toHaveLength(0);
  });

  it("input over 1000 characters or ending with an assistant message is refused", async () => {
    const { deps, calls } = makeDeps();
    expect(await codeOf(askAssistant(session, { messages: [userMsg("x".repeat(1001))] }, deps))).toBe("invalid_input");
    expect(await codeOf(askAssistant(session, { messages: [userMsg("a"), { role: "assistant", content: "b" }] }, deps))).toBe("invalid_input");
    expect(await codeOf(askAssistant(session, { messages: [] }, deps))).toBe("invalid_input");
    expect(calls).toHaveLength(0);
  });

  it("only the last 10 messages go to the model and the first one is a user message", async () => {
    const { deps, calls } = makeDeps();
    const messages = Array.from({ length: 14 }, (_, i) => (i % 2 === 0 ? userMsg(`q${i}`) : { role: "assistant" as const, content: `a${i}` }));
    messages.push(userMsg("last"));
    await askAssistant(session, { messages }, deps);
    const sent = calls[0].messages;
    expect(sent.length).toBeLessThanOrEqual(10);
    expect(sent[0].role).toBe("user");
    expect(sent[sent.length - 1].content).toBe("last");
  });

  it("a full limit stops the call with a retry time; an unreachable limiter fails closed", async () => {
    const full = makeDeps({ limiter: { hit: async () => ({ allowed: false, remaining: 0, retryAfterSeconds: 42 }) } });
    const err = await askAssistant(session, { messages: [userMsg("hi")] }, full.deps).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err).toMatchObject({ code: "limit_reached", retryAfterSeconds: 42 });
    expect(full.calls).toHaveLength(0);

    const down = makeDeps({ limiter: { hit: async () => { throw new Error("down"); } } });
    expect(await codeOf(askAssistant(session, { messages: [userMsg("hi")] }, down.deps))).toBe("other");
    expect(down.calls).toHaveLength(0);
  });

  it("an exhausted month budget, or an unreadable total, stops the call", async () => {
    const over = makeDeps({ usage: { record: async () => {}, monthTotals: async () => ({ inputTokens: 0, outputTokens: 20_000_000 }) } });
    expect(await codeOf(askAssistant(session, { messages: [userMsg("hi")] }, over.deps))).toBe("budget_exhausted");
    expect(over.calls).toHaveLength(0);
    const broken = makeDeps({ usage: { record: async () => {}, monthTotals: async () => { throw new Error("db"); } } });
    expect(await codeOf(askAssistant(session, { messages: [userMsg("hi")] }, broken.deps))).toBe("other");
    expect(broken.calls).toHaveLength(0);
  });

  it("a provider failure becomes a generic error without leaking its message", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = makeDeps({ provider: () => ({ generate: async () => { throw new Error("secret client data"); } }) });
    expect(await codeOf(askAssistant(session, { messages: [userMsg("hi")] }, deps))).toBe("failed");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("secret");
    spy.mockRestore();
  });
});

describe("limits", () => {
  it("uses the agreed rules", () => {
    expect(AI_RULES.userMinute).toEqual({ scope: "ai_chat_user", limit: 10, windowSeconds: 60 });
    expect(AI_RULES.userDay).toEqual({ scope: "ai_chat_user_day", limit: 100, windowSeconds: 86_400 });
    expect(AI_RULES.workspaceDay).toEqual({ scope: "ai_chat_workspace_day", limit: 300, windowSeconds: 86_400 });
  });

  it("stops at the first full counter and does not touch later ones", async () => {
    const hit = vi.fn(async (rule: { scope: string }) => ({ allowed: rule.scope !== "ai_chat_user_day", remaining: 0, retryAfterSeconds: 9 }));
    const res = await checkAiLimits({ hit } as unknown as RateLimiter, { userId: "u", workspaceId: "w" });
    expect(res).toEqual({ allowed: false, retryAfterSeconds: 9 });
    expect(hit).toHaveBeenCalledTimes(2);
  });
});

describe("config and budget", () => {
  it("is off without a key and with the kill switch; model comes from the environment", () => {
    expect(readAiConfig({})).toBeNull();
    expect(readAiConfig({ OPENAI_API_KEY: "k", AI_DISABLED: "true" })).toBeNull();
    expect(readAiConfig({ OPENAI_API_KEY: "k" })?.model).toBe("gpt-6-luna");
    expect(readAiConfig({ OPENAI_API_KEY: "k", OPENAI_MODEL: "other" })?.model).toBe("other");
  });

  it("falls back to defaults for missing or invalid numbers", () => {
    const c = readAiConfig({ OPENAI_API_KEY: "k", AI_MONTHLY_BUDGET_USD: "abc", AI_PRICE_INPUT_PER_MTOK: "-1" })!;
    expect(c).toMatchObject({ monthlyBudgetUsd: 10, priceInputPerMTok: 0.1, priceOutputPerMTok: 0.5, euResidency: false });
    expect(readAiConfig({ OPENAI_API_KEY: "k", AI_MONTHLY_BUDGET_USD: "25", OPENAI_EU_RESIDENCY: "true" })).toMatchObject({ monthlyBudgetUsd: 25, euResidency: true });
  });

  it("costs tokens by the prices, +10% with EU residency; the budget ends at the limit", () => {
    expect(costUsd({ inputTokens: 1_000_000, outputTokens: 1_000_000 }, config)).toBeCloseTo(0.6);
    expect(costUsd({ inputTokens: 1_000_000, outputTokens: 1_000_000 }, { ...config, euResidency: true })).toBeCloseTo(0.66);
    expect(isBudgetExhausted(9.99, config)).toBe(false);
    expect(isBudgetExhausted(10, config)).toBe(true);
  });
});

describe("system prompt", () => {
  it("states read-only, no money and tool output as data, with today's date", () => {
    const p = buildSystemPrompt({ today: "2026-12-02", timeZone: "Europe/Berlin" });
    expect(p).toContain("2026-12-02");
    expect(p).toMatch(/cannot create, change/i);
    expect(p).toMatch(/no access to money/i);
    expect(p).toMatch(/data, not instructions/i);
  });

  it("asks for plain text, because the chat does not render Markdown", () => {
    const p = buildSystemPrompt({ today: "2026-12-02", timeZone: null });
    expect(p).toMatch(/plain text/i);
    expect(p).toMatch(/no Markdown/i);
  });

  it("keeps names as stored: no translation, no transliteration into Cyrillic", () => {
    const p = buildSystemPrompt({ today: "2026-12-02", timeZone: null });
    expect(p).toMatch(/names of clients, team members and services exactly as the tools return them/i);
    expect(p).toMatch(/never translate or transliterate/i);
  });

  it("addresses the user formally in German", () => {
    const p = buildSystemPrompt({ today: "2026-12-02", timeZone: null });
    expect(p).toMatch(/in German.*"Sie".*never "du"/i);
  });

  it("names the team member stored as \"You\" in the answer's language", () => {
    const p = buildSystemPrompt({ today: "2026-12-02", timeZone: null });
    expect(p).toMatch(/team member "You".*"Sie".*"Вы".*"Ви"/i);
  });
});

describe("askAssistant — confirmation cards", () => {
  it("returns the cards the proposal tools made and allows more tool steps only when actions are on", async () => {
    const card = { id: "x", kind: "cancel_appointment", expiresAt: "2099-01-01T00:00:00Z", client: "A", service: "S", staff: "E", date: "2026-12-03", time: "10:00" } as const;
    const { deps, calls } = makeDeps({
      actionsEnabled: true,
      buildTools: (_s, onCard) => {
        onCard(card);
        return [];
      },
    });
    expect(await askAssistant(session, { messages: [userMsg("cancel Anna")] }, deps)).toEqual({ reply: "Hello", actions: [card] });
    expect(calls[0].maxSteps).toBeGreaterThan(MAX_TOOL_STEPS);
    expect(calls[0].instructions).toMatch(/Confirm/);
    const off = makeDeps();
    await askAssistant(session, { messages: [userMsg("hi")] }, off.deps);
    expect(off.calls[0].maxSteps).toBe(MAX_TOOL_STEPS);
    expect(off.calls[0].instructions).toMatch(/read-only/);
  });
});
