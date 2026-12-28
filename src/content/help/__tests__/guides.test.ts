import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getMessages, locales } from "@/lib/i18n";
import { audiences, fillLabels, getGuide, guides, type TopicId } from "../guides";
import { helpTexts } from "../texts";

const stepIds = audiences.flatMap((a) => Object.entries(guides[a]).flatMap(([id, n]) => Array.from({ length: n }, (_, i) => `${id}-${i + 1}`)));

describe.each(locales)("step-by-step guides (%s)", (locale) => {
  it("has a text, a picture and a marked button for every step", () => {
    for (const audience of audiences) {
      for (const topic of getGuide(audience, locale, getMessages(locale))) {
        expect(topic.steps).toHaveLength((guides[audience] as Record<string, number>)[topic.id]);
        for (const step of topic.steps) {
          expect(step.text).not.toMatch(/[{}]/);
          expect(existsSync(`public${step.image}`), step.image).toBe(true);
          const [left, top, width, height] = step.spot;
          expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
          expect(left + width).toBeLessThanOrEqual(100.5);
          expect(top + height).toBeLessThanOrEqual(100.5);
        }
      }
    }
  });

  it("keeps no unused pictures and no full stop after a heading", () => {
    expect(readdirSync(`public/static/help/${locale}`).sort()).toEqual(stepIds.map((id) => `${id}.webp`).sort());
    for (const id of Object.keys(helpTexts[locale].topics)) expect(helpTexts[locale].topics[id as TopicId].title).not.toMatch(/\.$/);
  });
});

it("refuses a button name that the app does not have", () => {
  expect(() => fillLabels("{nav.nothing}", getMessages("en"))).toThrow();
});
