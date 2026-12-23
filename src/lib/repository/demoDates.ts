/** Every demo date in the presets is written relative to this day ("today" of the demo). */
export const DEMO_DAY = "2026-09-22";

const DAY_MS = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Moves all dates of the demo data so that DEMO_DAY becomes `today`: the demo never looks abandoned. */
export function shiftDemoDates<T>(seed: T, today: string): T {
  const shift = utc(today) - utc(DEMO_DAY);
  if (shift === 0) return seed;
  return JSON.parse(
    JSON.stringify(seed).replace(/"(\d{4}-\d{2}-\d{2})(?=["T])/g, (_, date: string) => {
      return `"${new Date(utc(date) + Math.round(shift / DAY_MS) * DAY_MS).toISOString().slice(0, 10)}`;
    }),
  ) as T;
}
