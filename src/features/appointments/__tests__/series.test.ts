import { describe, expect, it, vi } from "vitest";
import { planSeries, saveSeries, SeriesPartialSaveError } from "../series";
import type { Appointment } from "../types";
import type { ServiceDefinition } from "@/features/services/types";

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: "a1",
    client: "Anna Müller",
    service: "Haircut",
    staff: "Elena",
    resourceId: null,
    date: "2026-09-22",
    time: "09:00",
    durationMinutes: 45,
    price: 55,
    currency: "EUR",
    notes: "",
    visibility: "normal",
    financialBucket: "main",
    status: "confirmed",
    paid: false,
    seriesId: null,
    recurrence: null,
    ...overrides,
  };
}

const haircut: ServiceDefinition = {
  id: "svc-haircut",
  name: "Haircut",
  durationMinutes: 45,
  price: 55,
  currency: "EUR",
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 10,
  allowedStaffIds: [],
  requiredResourceType: null,
};

const dates = ["2026-09-22", "2026-09-29", "2026-10-06"];
const build = (date: string) => makeAppointment({ id: `new-${date}`, date });

describe("planSeries", () => {
  it("leaves out taken dates and names them", () => {
    const plan = planSeries(dates, build, [makeAppointment({ id: "x", date: "2026-09-29" })], [haircut]);
    expect(plan.appointments.map((a) => a.date)).toEqual(["2026-09-22", "2026-10-06"]);
    expect(plan.skippedDates).toEqual(["2026-09-29"]);
  });
  it("is empty when every date is taken (the form must not close then)", () => {
    const plan = planSeries(dates, build, dates.map((date) => makeAppointment({ id: `x-${date}`, date })), [haircut]);
    expect(plan).toEqual({ appointments: [], skippedDates: dates });
  });
});

describe("saveSeries", () => {
  const items = dates.map(build);
  it("stops at the first refusal and says what was saved and what was not", async () => {
    const cause = new Error("conflict");
    const save = vi.fn(async (a: Appointment) => {
      if (a.date === dates[2]) throw cause;
    });
    const error = await saveSeries(items, save).catch((e) => e);
    expect(error).toBeInstanceOf(SeriesPartialSaveError);
    expect(error).toMatchObject({ savedDates: dates.slice(0, 2), unsavedDates: [dates[2]], cause });
  });
  it("nothing saved yet: the original error", async () => {
    const cause = new Error("forbidden");
    await expect(saveSeries(items, async () => { throw cause; })).rejects.toBe(cause);
  });
});
