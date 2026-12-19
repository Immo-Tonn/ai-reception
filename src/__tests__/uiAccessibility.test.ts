import { readFileSync } from "node:fs";
import { formatMinutes } from "@/lib/i18n/format";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { tabTarget } from "@/components/ui/Sheet/focusTrap";
import { getMessages, locales } from "@/lib/i18n";

const read = (file: string) => readFileSync(path.resolve(__dirname, "../..", file), "utf8");

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe("status text contrast (light theme)", () => {
  const light = read("src/styles/tokens.css").split("@media (prefers-color-scheme: dark)")[0];
  const token = (name: string) => {
    const value = light.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1];
    if (!value) throw new Error(`--${name} not found`);
    return value;
  };

  it.each(["confirmed", "pending", "negative"])("%s text reaches 4.5:1 on every light surface", (status) => {
    for (const surface of ["color-surface", "color-paper", "tint-blue", "tint-mint", "tint-peach", "tint-yellow", "tint-pink", "tint-lavender"]) {
      expect(contrast(token(`status-text-${status}`), token(surface)), surface).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(["positive", "warning", "negative", "neutral"])("%s badge on the fixed light panel reaches 4.5:1", (tone) => {
    expect(contrast(token(`panel-status-${tone}-text`), token(`panel-status-${tone}-bg`))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("Tab inside a Sheet", () => {
  it("wraps at both ends and leaves the steps in between to the browser", () => {
    expect(tabTarget(2, 3, false, true)).toBe(0);
    expect(tabTarget(0, 3, true, true)).toBe(2);
    expect(tabTarget(1, 3, false, true)).toBeNull();
    expect(tabTarget(1, 3, true, true)).toBeNull();
  });

  it("enters from the dialog itself or from outside, and stays put without focusable items", () => {
    expect(tabTarget(-1, 3, false, false)).toBe(0);
    expect(tabTarget(-1, 3, true, false)).toBe(2);
    expect(tabTarget(-1, 3, false, true)).toBeNull();
    expect(tabTarget(-1, 0, false, false)).toBe(-1);
  });
});

describe("public booking page", () => {
  it("has one main landmark, shared by the page and the embed", () => {
    const wizard = read("src/app/book/[workspaceSlug]/BookingWizard.tsx");
    expect(wizard.match(/<main/g)).toHaveLength(1);
    expect(read("src/app/book/[workspaceSlug]/page.tsx")).not.toContain("<main");
    expect(read("src/app/book/[workspaceSlug]/embed/page.tsx")).not.toContain("<main");
  });

  it("the helper's launcher steps aside for the sticky confirm bar", () => {
    expect(read("src/app/book/[workspaceSlug]/BookingWizard.tsx")).toContain("data-booking-actions");
    expect(read("src/app/book/[workspaceSlug]/PublicAssistant.module.css")).toContain("body:has([data-booking-actions]) .launcher");
  });
});

describe("headings", () => {
  it.each(locales)("%s: never end with a period", (locale) => {
    const { home, analytics } = getMessages(locale);
    expect([home.title, analytics.errorTitle].filter((title) => title.endsWith("."))).toEqual([]);
  });
});

describe("minutes label", () => {
  it("is written in the user's language", () => {
    expect((["en", "de", "ru", "uk"] as const).map((l) => formatMinutes(45, l).replace(/\s/g, " "))).toEqual(["45 min", "45 Min.", "45 мин", "45 хв"]);
  });
});
