import { describe, expect, it, vi } from "vitest";
import { browserAlert, scrub, sendToTelegram, serverAlert } from "../alerts";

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
    expect(blocked).toContain("https://evil.example");
    expect(blocked).not.toMatch(/secret/i);
    expect(serverAlert(new TypeError("boom"), "/book/[workspaceSlug] (render)")).toContain("TypeError: boom");
  });

  it("sends nothing without configuration and never throws", async () => {
    const send = vi.fn().mockRejectedValue(new Error("boom"));
    expect(await sendToTelegram("x", {}, send)).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(await sendToTelegram("x", { TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" }, send)).toBe(false);
  });
});
