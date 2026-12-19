import { afterEach, describe, expect, it, vi } from "vitest";
import type { RateLimitRule } from "@/server/ratelimit/rateLimiter";
import { browserAlert, notify, scrub, sendToTelegram, serverAlert } from "../alerts";

const hit = vi.hoisted(() => vi.fn());
vi.mock("@/server/ratelimit", () => ({ getRateLimiter: () => ({ hit }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("alerts", () => {
  it("removes personal data and secrets from messages", () => {
    const text = scrub('Client "Anna Petrova" anna@mail.de +49 170 1234567 token abcdefghijklmnopqrstuvwxyz123 https://x.de/a?key=1');
    for (const secret of ["Anna", "mail.de", "1234567", "abcdefghijkl", "key=1"]) expect(text).not.toContain(secret);
  });

  it("names only the page section, and ignores noise", () => {
    const alert = browserAlert({ message: "TypeError: x is not a function", page: "/anna-salon/clients" })!;
    expect(alert).toContain("x is not a function");
    expect(alert).not.toContain("anna-salon");
    expect(browserAlert({ message: "ResizeObserver loop limit exceeded", page: "/" })).toBeNull();
    expect(browserAlert({ hello: 1 })).toBeNull();
  });

  it("describes a blocked resource and a server error", () => {
    const blocked = browserAlert({
      "csp-report": { "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/x.js?t=secret", "document-uri": "https://livetermin.de/connect-calendar/SECRET" },
    })!;
    expect(blocked).toContain("Что: evil[.]example\n");
    expect(blocked).not.toContain("://");
    expect(blocked).not.toMatch(/secret/i);
    expect(serverAlert(new TypeError("boom"), "/book/[workspaceSlug] (render)")).toContain("TypeError: boom");
  });

  it("ignores eval probes but still reports blocked inline code", () => {
    const report = (uri: string) => browserAlert({ "csp-report": { "effective-directive": "script-src", "blocked-uri": uri } });
    expect(report("eval")).toBeNull();
    expect(report("inline")).toContain("Что: inline");
    expect(report("data:text/html,evil.example")).toContain("Что: data\n");
  });

  it("leaves nothing clickable in text sent by a browser", () => {
    const alert = browserAlert({ message: "Error: log in at https://evil.example/a tg://resolve?domain=x evil.example/b www.evil.example @evil_bot", page: "/" })!;
    expect(alert).not.toMatch(/:\/\/|@|\w\.\w/);
    expect(alert).toContain("Error: log in at [url]");
    const rule = browserAlert({ "csp-report": { "effective-directive": "evil.example", "blocked-uri": "inline" } })!;
    expect(rule).not.toContain("evil.example");
  });

  it("keeps server alerts flowing when the browser budget is used up", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "t");
    vi.stubEnv("TELEGRAM_CHAT_ID", "1");
    const send = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", send);
    hit.mockImplementation(async (rule: RateLimitRule) => ({ allowed: rule.scope !== "alert_browser_all" }));
    await notify("browser problem", "browser");
    expect(send).not.toHaveBeenCalled();
    await notify("server problem");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends nothing without configuration and never throws", async () => {
    const send = vi.fn().mockRejectedValue(new Error("boom"));
    expect(await sendToTelegram("x", {}, send)).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(await sendToTelegram("x", { TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" }, send)).toBe(false);
  });
});
