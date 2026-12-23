import type { Locale, Messages } from "@/lib/i18n";
import { helpTexts } from "./texts";
import shots from "./shots.json";

/** Two step-by-step guides with screenshots. How to refresh the pictures: docs/HELP_GUIDES.md */
export const audiences = ["business", "client"] as const;
export type Audience = (typeof audiences)[number];

/** Topic -> number of steps. Step `start-2` = text `start.steps[1]` = picture `start-2.webp`. */
export const guides = {
  business: { start: 5, services: 3, team: 4, link: 1, requests: 4, manual: 4 },
  client: { book: 5, status: 2, change: 3, mine: 3 },
} as const satisfies Record<Audience, Record<string, number>>;

export type TopicId = { [A in Audience]: keyof (typeof guides)[A] }[Audience];
/** Where the button is on the picture, in percent: left, top, width, height. */
export type Spot = readonly [number, number, number, number];
export type Step = { id: string; text: string; image: string; spot: Spot };
export type Topic = { id: string; title: string; steps: Step[] };

export const isAudience = (value: string): value is Audience => (audiences as readonly string[]).includes(value);

/** `{nav.more}` becomes the real button name, so a guide can never name a button differently from the app. */
export function fillLabels(text: string, messages: Messages): string {
  return text.replace(/\{([\w.]+)\}/g, (_, path: string) => {
    const value = path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], messages);
    if (typeof value !== "string") throw new Error(`Unknown label in a help text: ${path}`);
    return value;
  });
}

export function getGuide(audience: Audience, locale: Locale, messages: Messages): Topic[] {
  const spots = shots[locale] as unknown as Record<string, Spot>;
  return Object.keys(guides[audience]).map((id) => {
    const { title, steps } = helpTexts[locale].topics[id as TopicId];
    return {
      id,
      title,
      steps: steps.map((text, index) => {
        const step = `${id}-${index + 1}`;
        return { id: step, text: fillLabels(text, messages), image: `/static/help/${locale}/${step}.webp`, spot: spots[step] };
      }),
    };
  });
}
