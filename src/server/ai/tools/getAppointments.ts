import "server-only";
import { z } from "zod";
import type { Session } from "@/server/auth/session";
import { assertCan } from "@/server/permissions/roles";
import { listAppointments } from "@/server/services/appointments.service";
import type { AiTool } from "../provider";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const MAX_ROWS = 50;
const MAX_DAYS = 31;
const HIDDEN_STATUSES = new Set(["cancelled", "rescheduled"]);

export const getAppointmentsInput = z.object({
  from: date.describe("First day, YYYY-MM-DD (workspace local date)"),
  to: date.optional().describe("Last day inclusive, YYYY-MM-DD; default = from; at most 31 days after from"),
  staffName: z.string().trim().max(100).optional().describe("Only this team member (part of the name)"),
});

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/**
 * Appointments in a date range. Whitelisted fields only — never price, amount,
 * invoice, payment, financial bucket or notes. An appointment that is not
 * plainly "normal" (private / owner-only / custom visibility) or that the viewer
 * may not see is reported as BUSY time without client or service, even to the
 * owner: nothing sensitive goes to the AI provider.
 */
export function createGetAppointmentsTool(session: Session): AiTool {
  return {
    name: "getAppointments",
    description:
      "List appointments of the business between two dates (inclusive). Returns id (to move or cancel it), date, start time, duration, team member, status, client and service. Some entries are only 'busy' time without details.",
    inputSchema: getAppointmentsInput,
    async execute(raw) {
      assertCan(session.role, "appointments.view");
      const input = getAppointmentsInput.parse(raw);
      const to = input.to ?? input.from;
      if (to < input.from || dayDiff(input.from, to) > MAX_DAYS) return { error: "invalid_date_range", maxDays: MAX_DAYS };
      const needle = input.staffName?.toLowerCase();

      const rows = (await listAppointments(session))
        .filter((a) => a.date >= input.from && a.date <= to && !HIDDEN_STATUSES.has(a.status))
        .filter((a) => !needle || a.staff.toLowerCase().includes(needle))
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

      const appointments = rows.slice(0, MAX_ROWS).map((a) =>
        a.masked || a.visibility !== "normal"
          ? { date: a.date, time: a.time, durationMinutes: a.durationMinutes, staff: a.staff, busy: true as const }
          : {
              id: a.id,
              date: a.date,
              time: a.time,
              durationMinutes: a.durationMinutes,
              staff: a.staff,
              status: a.status,
              client: a.client,
              service: a.service,
            },
      );
      return { appointments, total: rows.length, truncated: rows.length > MAX_ROWS };
    },
  };
}
