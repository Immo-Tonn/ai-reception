import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/server/auth/session";

// The slot engine has its own tests; here it is replaced to check what the model receives.
const state = vi.hoisted(() => ({ slots: [] as { time: string; staffId: string; staffName: string }[] }));
vi.mock("@/features/appointments/availability", () => ({ computeSlotsFor: () => [...state.slots] }));
vi.mock("@/server/repository/registry", () => ({
  getServerServicesRepository: () => ({ list: async () => [{ id: "s1", name: "Cut", durationMinutes: 30 }] }),
  getServerStaffRepository: () => ({ list: async () => [] }),
  getServerResourcesRepository: () => ({ list: async () => [] }),
  getServerAppointmentsRepository: () => ({ list: async () => [] }),
  getServerScheduling: async () => ({ workingHours: [] }),
}));
vi.mock("@/server/services/finance.service", () => ({ getWorkspaceTimeZone: async () => "Europe/Berlin" }));
vi.mock("@/server/externalCalendar/deps", () => ({ getExternalBusyLoader: () => null }));

import { createFindAvailableSlotsTool } from "../tools/findAvailableSlots";

const session: Session = { userId: "u", workspaceId: "w", role: "owner" };

/** `count` start times every 15 minutes from 09:00, for one team member. */
const day = (staffName: string, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const minutes = 9 * 60 + i * 15;
    const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    return { time, staffId: staffName, staffName };
  });

beforeEach(() => {
  state.slots = [];
});

describe("findAvailableSlots tool", () => {
  it("gives the model every free time of every team member, up to the end of the day", async () => {
    state.slots = [...day("Anna", 35), ...day("Berta", 35)];

    const out = (await createFindAvailableSlotsTool(session).execute({ date: "2026-12-11", serviceId: "s1" })) as {
      team: { staff: string; times: string[] }[];
      total: number;
    };

    expect(out.total).toBe(70);
    expect(out.team.map((t) => t.staff)).toEqual(["Anna", "Berta"]);
    for (const person of out.team) {
      expect(person.times).toEqual(day(person.staff, 35).map((s) => s.time));
      expect(person.times.at(-1)).toBe("17:30");
    }
  });
});
