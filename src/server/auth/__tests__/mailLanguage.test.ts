import { beforeEach, describe, expect, it, vi } from "vitest";

const locale = vi.fn(async () => "uk");
const publicBaseUrl = vi.fn(() => ({ baseUrl: "https://app.test" as string | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "app.test" }) }));
vi.mock("@/lib/i18n/next", () => ({ getRequestLocale: () => locale() }));
vi.mock("@/lib/config/publicBaseUrl", () => ({ getPublicBaseUrl: () => publicBaseUrl() }));

const { getMailLanguage } = await import("../mailLanguage");

beforeEach(() => {
  locale.mockResolvedValue("uk");
  publicBaseUrl.mockReturnValue({ baseUrl: "https://app.test" });
});

describe("getMailLanguage", () => {
  it("sends the page language to the e-mail templates", async () => {
    await expect(getMailLanguage()).resolves.toEqual({ lang: "uk", redirectTo: "https://app.test/?mail_lang=uk" });
  });

  it("keeps the language when the public address is not configured", async () => {
    publicBaseUrl.mockReturnValue({ baseUrl: null });
    await expect(getMailLanguage()).resolves.toEqual({ lang: "uk" });
  });

  it("never blocks sign-up or password reset", async () => {
    locale.mockRejectedValue(new Error("no request"));
    await expect(getMailLanguage()).resolves.toEqual({});
  });
});
