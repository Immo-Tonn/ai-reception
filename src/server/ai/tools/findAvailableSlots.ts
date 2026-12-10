import "server-only";
import { z } from "zod";
import type { Session } from "@/server/auth/session";
import { assertCan } from "@/server/permissions/roles";
import { computeSlotsFor, type ExternalBusyInput } from "@/features/appointments/availability";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { addDays, nowAsWallClock, wallToInstant } from "@/lib/time/zonedTime";
import { getExternalBusyLoader } from "@/server/externalCalendar/deps";
import { externalBusyForEngine } from "@/server/externalCalendar/engineInput";
import {
  getServerAppointmentsRepository,
  getServerResourcesRepository,
  getServerScheduling,
  getServerServicesRepository,
  getServerStaffRepository,
} from "@/server/repository/registry";
import { getWorkspaceTimeZone } from "@/server/services/finance.service";
import type { AiTool } from "../provider";

export const findAvailableSlotsInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").describe("Day, YYYY-MM-DD (workspace local date)"),
  serviceId: z.string().trim().max(100).optional().describe("Service id from a previous call. Omit to get the list of services first."),
  staffName: z.string().trim().max(100).optional().describe("Only this team member (part of the name); omit for anyone"),
});

/**
 * Free time on one day, from the SAME engine the calendar and the public booking
 * use (computeSlotsFor: working hours, time off, buffers, resources, external
 * calendars). Without a serviceId it returns the service list (id, name, duration —
 * NO prices) and the team so the model can pick one. Read-only: nothing is booked.
 */
export function createFindAvailableSlotsTool(session: Session): AiTool {
  return {
    name: "findAvailableSlots",
    description:
      "Find free appointment times on one day for a service. Call it first without serviceId to see the services and team, then again with serviceId.",
    inputSchema: findAvailableSlotsInput,
    async execute(raw) {
      assertCan(session.role, "appointments.view");
      const input = findAvailableSlotsInput.parse(raw);
      const wid = session.workspaceId;

      const [services, staff, resources] = await Promise.all([
        getServerServicesRepository(wid).list(),
        getServerStaffRepository(wid).list(),
        getServerResourcesRepository(wid).list(),
      ]);
      const activeServices = services.filter((s) => s.active !== false);
      const activeStaff = staff.filter((s) => s.active !== false);
      if (!input.serviceId) {
        return {
          services: activeServices.map((s) => ({ id: s.id, name: s.name, durationMinutes: s.durationMinutes })),
          team: activeStaff.map((s) => s.name),
        };
      }
      const service = activeServices.find((s) => s.id === input.serviceId);
      if (!service) return { error: "service_not_found" };

      let staffId: string | null = null;
      if (input.staffName) {
        const needle = input.staffName.toLowerCase();
        const person = activeStaff.find((s) => s.name.toLowerCase().includes(needle));
        if (!person) return { error: "staff_not_found", team: activeStaff.map((s) => s.name) };
        staffId = person.id;
      }

      const tz = await getWorkspaceTimeZone(session);
      if (!tz && !isDemoWorkspaceSlug(wid)) return { error: "timezone_unknown" };

      const [existing, scheduling, external] = await Promise.all([
        getServerAppointmentsRepository(wid).list(),
        getServerScheduling(wid),
        externalBusy(session, input.date, tz, activeStaff),
      ]);

      const slots = computeSlotsFor({
        serviceId: service.id,
        staffId,
        services,
        staff,
        resources,
        existingAppointments: existing,
        workingHours: scheduling.workingHours,
        date: input.date,
        notBefore: tz ? nowAsWallClock(new Date(), tz) : undefined,
        ...external,
      }).sort((a, b) => a.time.localeCompare(b.time) || a.staffName.localeCompare(b.staffName));

      // Never cut this list: the model reads the last time it gets as the end of the
      // free day. Grouping by person keeps it small (each name is sent once).
      const byStaff = new Map<string, { staff: string; times: string[] }>();
      for (const slot of slots) {
        const person = byStaff.get(slot.staffId) ?? { staff: slot.staffName, times: [] };
        person.times.push(slot.time);
        byStaff.set(slot.staffId, person);
      }

      return {
        date: input.date,
        service: { id: service.id, name: service.name, durationMinutes: service.durationMinutes },
        team: [...byStaff.values()],
        total: slots.length,
      };
    },
  };
}

/** Busy time from connected external calendars (browse freshness). If it cannot be read, nobody is offered. */
async function externalBusy(
  session: Session,
  date: string,
  tz: string | null,
  staff: { id: string; name: string }[],
): Promise<ExternalBusyInput> {
  if (!tz || isDemoWorkspaceSlug(session.workspaceId)) return {};
  const loader = getExternalBusyLoader();
  if (!loader) return {};
  try {
    const result = await loader({
      workspaceId: session.workspaceId,
      from: wallToInstant(addDays(date, -1), "00:00", tz),
      until: wallToInstant(addDays(date, 2), "00:00", tz),
      mode: "browse",
    });
    return externalBusyForEngine(result, tz, staff as Parameters<typeof externalBusyForEngine>[2]);
  } catch {
    return { externalUnavailableStaffIds: staff.map((s) => s.id) };
  }
}
