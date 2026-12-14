import "server-only";
import { z } from "zod";
import { computeSlots, computeAvailableDatesForCatalog, type PublicBookingDeps, type PublicCatalog } from "@/server/booking/publicBooking.service";
import { customerStaffLabel } from "@/features/staff/customerLabel";
import { resolveToday } from "@/lib/time/zonedTime";
import type { AiTool } from "../provider";

/** What the model may offer the visitor: a pre-filled booking they confirm themselves (the AI never books). */
export interface BookingProposal {
  serviceId: string;
  serviceName: string;
  /** `null` = any available person. */
  staffId: string | null;
  staffName: string;
  date: string;
  time: string;
}

export const MAX_PROPOSALS = 3;
const MAX_SLOTS = 24;
const MAX_DATES = 14;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

type SlotDeps = Pick<PublicBookingDeps, "admin" | "now" | "externalBusy">;

/**
 * Tools of the CUSTOMER-facing assistant. They read only what the business already
 * shows on its public booking page (name, address, services, team, free times) —
 * never a client, an appointment, a price or a payment. Nothing is booked: the
 * model can only add a proposal, which the visitor opens in the normal booking form.
 */
export function buildPublicTools(catalog: PublicCatalog, deps: SlotDeps, proposals: BookingProposal[]): AiTool[] {
  const business = catalog.workspace.name;
  const services = catalog.services.filter((s) => s.active !== false);
  const personName = (name: string) => customerStaffLabel(name, { businessName: business, neutralLabel: business });
  const team = catalog.staff.filter((s) => s.active !== false);

  /** "" / undefined = anyone. Returns `undefined` for a name that matches nobody. */
  function resolveStaff(name: string | undefined): { id: string | null; name: string } | undefined {
    if (!name?.trim()) return { id: null, name: "" };
    const needle = name.trim().toLowerCase();
    const found = team.find((s) => personName(s.name).toLowerCase().includes(needle));
    return found ? { id: found.id, name: personName(found.name) } : undefined;
  }
  const serviceById = (id: string) => services.find((s) => s.id === id);

  const getBusinessInfo: AiTool = {
    name: "getBusinessInfo",
    description: "Name, address, opening contact data and description of this business, as shown to customers.",
    inputSchema: z.object({}),
    async execute() {
      const p = catalog.profile;
      return {
        name: business,
        description: p.description,
        address: [p.addressLine1, [p.postalCode, p.city].filter(Boolean).join(" "), p.country].filter(Boolean).join(", "),
        phone: p.phone,
        email: p.email,
        website: p.website,
      };
    },
  };

  const listServices: AiTool = {
    name: "listServices",
    description: "The services this business offers, with id, name, description and duration.",
    inputSchema: z.object({}),
    async execute() {
      return { services: services.map((s) => ({ id: s.id, name: s.name, description: s.description ?? "", durationMinutes: s.durationMinutes })) };
    },
  };

  const listTeam: AiTool = {
    name: "listTeam",
    description: "The team members customers can book, with their job title.",
    inputSchema: z.object({}),
    async execute() {
      return { team: team.map((s) => ({ name: personName(s.name), title: s.title ?? "" })) };
    },
  };

  const datesInput = z.object({
    serviceId: z.string().uuid(),
    staffName: z.string().trim().max(100).optional().describe("Only this team member; omit for anyone"),
    fromDate: date.optional().describe("First day to look at; default today"),
    days: z.number().int().min(1).max(MAX_DATES).optional().describe("How many days to look at, default 14"),
  });
  const findAvailableDates: AiTool = {
    name: "findAvailableDates",
    description: "Days that have at least one free time for a service (next two weeks by default). Use it to answer 'when is the next free time'.",
    inputSchema: datesInput,
    async execute(raw) {
      const input = datesInput.parse(raw);
      if (!serviceById(input.serviceId)) return { error: "service_not_found" };
      const staff = resolveStaff(input.staffName);
      if (!staff) return { error: "staff_not_found", team: team.map((s) => personName(s.name)) };
      const from = input.fromDate ?? resolveToday(deps.now?.() ?? new Date(), catalog.workspace.timezone);
      const dates = await computeAvailableDatesForCatalog(deps, catalog, input.serviceId, staff.id, from, input.days ?? MAX_DATES);
      return { dates: dates.slice(0, MAX_DATES) };
    },
  };

  const slotsInput = z.object({
    serviceId: z.string().uuid(),
    date,
    staffName: z.string().trim().max(100).optional().describe("Only this team member; omit for anyone"),
  });
  const findAvailableSlots: AiTool = {
    name: "findAvailableSlots",
    description: "Free start times on one day for a service, with the team member for each time.",
    inputSchema: slotsInput,
    async execute(raw) {
      const input = slotsInput.parse(raw);
      if (!serviceById(input.serviceId)) return { error: "service_not_found" };
      const staff = resolveStaff(input.staffName);
      if (!staff) return { error: "staff_not_found", team: team.map((s) => personName(s.name)) };
      const slots = (await computeSlots(deps, catalog, input.serviceId, staff.id, input.date))
        .sort((a, b) => a.time.localeCompare(b.time) || a.staffName.localeCompare(b.staffName));
      return {
        date: input.date,
        slots: slots.slice(0, MAX_SLOTS).map((s) => ({ time: s.time, staff: personName(s.staffName) })),
        total: slots.length,
        truncated: slots.length > MAX_SLOTS,
      };
    },
  };

  const proposeInput = z.object({
    serviceId: z.string().uuid(),
    date,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:mm"),
    staffName: z.string().trim().max(100).optional().describe("Omit for any available team member"),
  });
  const proposeBooking: AiTool = {
    name: "proposeBooking",
    description:
      "Offer the customer a specific free time. It checks the time is still free and shows the customer a button that opens the booking form pre-filled; the customer enters their details and confirms there. It does NOT book anything. At most 3 proposals.",
    inputSchema: proposeInput,
    async execute(raw) {
      const input = proposeInput.parse(raw);
      const service = serviceById(input.serviceId);
      if (!service) return { ok: false, reason: "service_not_found" };
      const staff = resolveStaff(input.staffName);
      if (!staff) return { ok: false, reason: "staff_not_found" };
      if (proposals.length >= MAX_PROPOSALS) return { ok: false, reason: "too_many_proposals" };
      const free = (await computeSlots(deps, catalog, input.serviceId, staff.id, input.date)).filter((s) => s.time === input.time);
      if (free.length === 0) return { ok: false, reason: "not_free" };
      proposals.push({
        serviceId: service.id,
        serviceName: service.name,
        staffId: staff.id,
        staffName: staff.id ? staff.name : "",
        date: input.date,
        time: input.time,
      });
      return { ok: true, note: "The customer now sees a button for this time. Tell them to press it. You cannot book." };
    },
  };

  return [getBusinessInfo, listServices, listTeam, findAvailableDates, findAvailableSlots, proposeBooking];
}
