import "server-only";
import type { Session } from "@/server/auth/session";
import { assertCan } from "@/server/permissions/roles";
import { activeStatuses } from "@/features/appointments/statusMeta";
import { HISTORY_STATUSES } from "@/features/appointments/statusRules";
import { getServerResourcesRepository, getServerServicesRepository, getServerStaffRepository } from "@/server/repository/registry";
import { getAppointment } from "@/server/services/appointments.service";
import { listClients } from "@/server/services/clients.service";
import { computeDaySlots } from "../tools/findAvailableSlots";
import type { AiActionStore } from "./store";
import type { ActionCard, AiActionKind, AiActionParams, ProposeResult } from "./types";

/** A proposal stays valid for this long. */
export const PROPOSAL_TTL_SECONDS = 10 * 60;
/** Cards a user may have open at the same time: stops a runaway model from filling the table. */
export const MAX_OPEN_PROPOSALS = 5;

const refuse = (error: Extract<ProposeResult, { proposed: false }>["error"], hint?: string[]): ProposeResult => ({ proposed: false, error, ...(hint ? { hint } : {}) });

async function save<K extends AiActionKind>(
  session: Session,
  store: AiActionStore,
  kind: K,
  params: AiActionParams[K],
  card: Omit<ActionCard, "id" | "kind" | "expiresAt">,
): Promise<ProposeResult> {
  if ((await store.countOpen(session.workspaceId, session.userId)) >= MAX_OPEN_PROPOSALS) return refuse("too_many_open_proposals");
  const saved = await store.create({ workspaceId: session.workspaceId, userId: session.userId, kind, params, ttlSeconds: PROPOSAL_TTL_SECONDS });
  return { proposed: true, card: { id: saved.id, kind, expiresAt: saved.expiresAt, ...card } };
}

async function catalog(session: Session) {
  const wid = session.workspaceId;
  const [services, staff, resources] = await Promise.all([
    getServerServicesRepository(wid).list(),
    getServerStaffRepository(wid).list(),
    getServerResourcesRepository(wid).list(),
  ]);
  return { services, staff, resources, activeStaff: staff.filter((s) => s.active !== false) };
}

/** One team member by (part of) the name; several or none = refused, so the model asks the user. */
function pickStaff(team: { id: string; name: string }[], name: string) {
  const needle = name.trim().toLowerCase();
  const exact = team.filter((s) => s.name.toLowerCase() === needle);
  const found = exact.length ? exact : team.filter((s) => s.name.toLowerCase().includes(needle));
  return found.length === 1 ? found[0] : found.length === 0 ? "none" : "many";
}

export interface CreateProposalInput {
  clientName: string;
  serviceId: string;
  staffName: string;
  date: string;
  time: string;
}

/**
 * Proposes a NEW appointment for an existing client at a time the engine says is free. Writes nothing
 * to the calendar: it stores a one-time proposal and returns the card. The server re-checks everything
 * (permission, conflicts, working hours) again when the user confirms.
 */
export async function proposeCreateAppointment(session: Session, store: AiActionStore, input: CreateProposalInput): Promise<ProposeResult> {
  assertCan(session.role, "appointments.create");
  const needle = input.clientName.trim().toLowerCase();
  const clients = (await listClients(session)).filter((c) => !c.archivedAt && c.name.trim().toLowerCase() === needle);
  if (clients.length === 0) return refuse("client_not_found");
  if (clients.length > 1) return refuse("client_ambiguous");
  const client = clients[0];

  const { services, staff, resources, activeStaff } = await catalog(session);
  const service = services.find((s) => s.id === input.serviceId && s.active !== false);
  if (!service) return refuse("service_not_found");
  const person = pickStaff(activeStaff, input.staffName);
  if (person === "none") return refuse("staff_not_found", activeStaff.map((s) => s.name));
  if (person === "many") return refuse("staff_ambiguous", activeStaff.map((s) => s.name));

  const day = await computeDaySlots(session, { date: input.date, service, staffId: person.id, services, staff, resources, activeStaff });
  if ("error" in day) return refuse(day.error);
  const slot = day.slots.find((s) => s.staffId === person.id && s.time === input.time);
  if (!slot) return refuse("slot_not_free");

  return save(
    session,
    store,
    "create_appointment",
    { clientId: client.id, serviceId: service.id, staffId: person.id, resourceId: slot.resourceId ?? null, date: input.date, time: input.time },
    { client: client.name, service: service.name, staff: person.name, date: input.date, time: input.time },
  );
}

/** A visible, upcoming, active appointment the viewer may change; `null` = say "not found". */
async function changeable(session: Session, appointmentId: string) {
  const appt = await getAppointment(session, appointmentId);
  if (!appt || appt.masked || appt.visibility !== "normal") return null;
  if (!activeStatuses.has(appt.status) || HISTORY_STATUSES.has(appt.status)) return "closed" as const;
  return appt;
}

export async function proposeMoveAppointment(
  session: Session,
  store: AiActionStore,
  input: { appointmentId: string; date: string; time: string },
): Promise<ProposeResult> {
  assertCan(session.role, "appointments.edit");
  const appt = await changeable(session, input.appointmentId);
  if (!appt) return refuse("appointment_not_found");
  if (appt === "closed") return refuse("appointment_not_changeable");

  const { services, staff, resources, activeStaff } = await catalog(session);
  const service = services.find((s) => s.id === appt.serviceId);
  const person = staff.find((s) => s.id === appt.staffId);
  if (!service || !person) return refuse("appointment_not_changeable");

  const day = await computeDaySlots(session, {
    date: input.date,
    service,
    staffId: person.id,
    services,
    staff,
    resources,
    activeStaff,
    ignoreAppointmentId: appt.id,
  });
  if ("error" in day) return refuse(day.error);
  if (!day.slots.some((s) => s.staffId === person.id && s.time === input.time)) return refuse("slot_not_free");

  return save(
    session,
    store,
    "move_appointment",
    { appointmentId: appt.id, date: input.date, time: input.time },
    { client: appt.client, service: appt.service, staff: appt.staff, date: input.date, time: input.time, fromDate: appt.date, fromTime: appt.time },
  );
}

export async function proposeCancelAppointment(session: Session, store: AiActionStore, input: { appointmentId: string }): Promise<ProposeResult> {
  assertCan(session.role, "appointments.cancel");
  const appt = await changeable(session, input.appointmentId);
  if (!appt) return refuse("appointment_not_found");
  if (appt === "closed") return refuse("appointment_not_changeable");
  return save(
    session,
    store,
    "cancel_appointment",
    { appointmentId: appt.id },
    { client: appt.client, service: appt.service, staff: appt.staff, date: appt.date, time: appt.time },
  );
}
