import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Appointment } from "@/features/appointments/types";
import type { Session } from "@/server/auth/session";

/** Which change of the business sends which e-mail to the client. */
const queued = vi.fn();
vi.mock("@/server/notifications/bookingMail", () => ({ queueBookingMails: (_db: unknown, mails: unknown[]) => queued(...mails) }));

let stored: Appointment;
vi.mock("@/server/repository/registry", async (original) => ({
  ...(await original<object>()),
  getServerAppointmentsRepository: () => ({
    list: async () => [],
    get: async () => stored,
    create: async (a: Appointment) => a,
    update: async (_id: string, patch: Partial<Appointment>) => ({ ...stored, ...patch }),
  }),
  getServerAuditLogRepository: () => ({ create: async () => undefined }),
  getServerServicesRepository: () => ({ list: async () => [] }),
  getServerStaffRepository: () => ({ list: async () => [] }),
  getServerWorkingHours: async () => [],
}));
vi.mock("@/features/appointments/availability", () => ({ checkSlotAvailable: () => ({ available: true }) }));
vi.mock("@/server/externalCalendar/deps", () => ({ getExternalBusyLoader: () => null }));
vi.mock("../../services/finance.service", () => ({ getWorkspaceTimeZone: async () => "Europe/Berlin" }));

const { cancelAppointment, createAppointment, moveAppointment, updateAppointment } = await import("@/server/services/appointments.service");

const session = { userId: "u", workspaceId: "11111111-1111-4111-8111-111111111111", role: "owner" } as unknown as Session;
const base: Appointment = {
  id: "22222222-2222-4222-8222-222222222222", client: "Anna", service: "Cut", staff: "Eva", resourceId: null, date: "2099-01-05", time: "10:00",
  durationMinutes: 60, price: 10, currency: "EUR", notes: "", visibility: "normal", financialBucket: "main", status: "pending", paid: false, seriesId: null, recurrence: null,
};
beforeEach(() => {
  queued.mockClear();
  stored = { ...base };
});
const types = () => queued.mock.calls.map((c) => (c[0] as { type: string }).type);

describe("business changes and client e-mails", () => {
  it("confirming a request", async () => {
    await updateAppointment(session, base.id, { status: "confirmed" });
    expect(types()).toEqual(["BOOKING_CONFIRMED"]);
  });
  it("cancelling, both ways; cancelling twice sends nothing more", async () => {
    await updateAppointment(session, base.id, { status: "cancelled" });
    await cancelAppointment(session, base.id);
    stored = { ...base, status: "cancelled" };
    await cancelAppointment(session, base.id);
    expect(types()).toEqual(["BOOKING_CANCELLED", "BOOKING_CANCELLED"]);
  });
  it("moving, with the time before", async () => {
    await moveAppointment(session, { id: base.id, date: "2099-01-06", time: "11:00" });
    expect(queued).toHaveBeenCalledWith(expect.objectContaining({ type: "BOOKING_RESCHEDULED", previous: { date: "2099-01-05", time: "10:00" } }));
  });
  it("notes, payment and an unchanged time are not news", async () => {
    await updateAppointment(session, base.id, { notes: "x", paid: true });
    await moveAppointment(session, { id: base.id, date: base.date, time: base.time });
    expect(types()).toEqual([]);
  });
  it("a new appointment: only when confirmed", async () => {
    const input = { ...base, id: undefined };
    await createAppointment(session, input as never);
    expect(types()).toEqual([]);
    await createAppointment(session, { ...input, status: "confirmed" } as never);
    expect(types()).toEqual(["BOOKING_CONFIRMED"]);
  });
});
