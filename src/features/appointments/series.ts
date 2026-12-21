import type { ServiceDefinition } from "@/features/services/types";
import { findConflicts } from "./conflicts";
import type { Appointment } from "./types";

/** Builds the occurrences of a new series; dates that are already taken are left out and reported. */
export function planSeries(
  dates: string[],
  build: (date: string) => Appointment,
  existing: Appointment[],
  services: ServiceDefinition[],
): { appointments: Appointment[]; skippedDates: string[] } {
  const appointments: Appointment[] = [];
  const skippedDates: string[] = [];
  for (const date of dates) {
    const candidate = build(date);
    if (findConflicts(candidate, [...existing, ...appointments], services).hasConflict) skippedDates.push(date);
    else appointments.push(candidate);
  }
  return { appointments, skippedDates };
}

/** Some occurrences of a series were saved, then one was refused (`cause`); the rest were not attempted. */
export class SeriesPartialSaveError extends Error {
  constructor(public savedDates: string[], public unsavedDates: string[], cause: unknown) {
    super("Series only partly saved", { cause });
    this.name = "SeriesPartialSaveError";
  }
}

/** Saves one by one and stops at the first refusal. Nothing saved yet = the original error. */
export async function saveSeries<T extends { date: string }>(items: T[], saveOne: (item: T) => Promise<unknown>): Promise<void> {
  for (const [i, item] of items.entries()) {
    try {
      await saveOne(item);
    } catch (error) {
      if (i === 0) throw error;
      throw new SeriesPartialSaveError(items.slice(0, i).map((x) => x.date), items.slice(i).map((x) => x.date), error);
    }
  }
}
