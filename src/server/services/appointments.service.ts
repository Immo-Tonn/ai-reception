import "server-only";
import type { Session } from "@/server/auth/session";
import { assertCan, can, PermissionDeniedError } from "@/server/permissions/roles";
import {
  getServerAppointmentsRepository,
  getServerAuditLogRepository,
  getServerServicesRepository,
  getServerStaffRepository,
  getServerWorkingHours,
} from "@/server/repository/registry";
import { RepositoryConflictError } from "@/server/repository/errors";
import {
  createAppointmentSchema,
  updateAppointmentSchema,
  moveAppointmentSchema,
  type CreateAppointmentInput,
  type UpdateAppointmentInput,
  type MoveAppointmentInput,
} from "@/server/validation/appointment.schema";
import { checkSlotAvailable, type ExternalBusyInput } from "@/features/appointments/availability";
import type { StaffMember } from "@/features/staff/types";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { addDays, wallToInstant } from "@/lib/time/zonedTime";
import { getExternalBusyLoader } from "@/server/externalCalendar/deps";
import { externalBusyForEngine } from "@/server/externalCalendar/engineInput";
import { activeStatuses } from "@/features/appointments/statusMeta";
import { checkInitialStatus, checkStatusTransition, HISTORY_STATUSES, wallNow, type DeleteBlocker, type WallNow, isHistoryCorrection } from "@/features/appointments/statusRules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { queueBookingMails, type BookingMailType } from "@/server/notifications/bookingMail";
import { getWorkspaceTimeZone } from "./finance.service";
import { BusinessRuleError } from "./businessRuleError";
import { applyVisibility, applyVisibilityToList, type VisibleAppointment } from "./masking";
import type { Appointment } from "@/features/appointments/types";

export { BusinessRuleError };

async function auditLog(
  session: Session,
  entry: Omit<import("@/features/auditLog/types").AuditLogEntry, "id" | "timestamp">,
) {
  const repo = getServerAuditLogRepository(session.workspaceId);
  await repo.create({
    ...entry,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  });
}

/** `appointments.view` scoped list, with §6 masking already applied. */
export async function listAppointments(session: Session): Promise<VisibleAppointment[]> {
  assertCan(session.role, "appointments.view");
  const repo = getServerAppointmentsRepository(session.workspaceId);
  const all = await repo.list();
  return applyVisibilityToList(all, session);
}

export async function getAppointment(
  session: Session,
  id: string,
): Promise<VisibleAppointment | undefined> {
  assertCan(session.role, "appointments.view");
  const repo = getServerAppointmentsRepository(session.workspaceId);
  const appt = await repo.get(id);
  return appt ? applyVisibility(appt, session) : undefined;
}

/**
 * The staff member's external calendar busy time around `date` (freshly
 * confirmed: `commit`). Demo workspaces and deployments without Supabase have
 * none. A real workspace whose time zone cannot be read is treated as
 * unconfirmed for that person rather than guessed.
 */
async function externalBusyFor(session: Session, staff: Pick<StaffMember, "id">, date: string, staffList: StaffMember[]): Promise<ExternalBusyInput> {
  if (isDemoWorkspaceSlug(session.workspaceId)) return {};
  const loader = getExternalBusyLoader();
  if (!loader) return {};
  const tz = await getWorkspaceTimeZone(session);
  if (!tz) return { externalUnavailableStaffIds: [staff.id] };
  const result = await loader({
    workspaceId: session.workspaceId,
    staffIds: [staff.id],
    from: wallToInstant(addDays(date, -1), "00:00", tz),
    until: wallToInstant(addDays(date, 2), "00:00", tz),
    mode: "commit",
  });
  return externalBusyForEngine(result, tz, staffList);
}

async function checkBusinessRules(
  session: Session,
  candidate: Pick<
    Appointment,
    "id" | "staff" | "resourceId" | "date" | "time" | "durationMinutes" | "service"
  > &
    Partial<Pick<Appointment, "staffId" | "serviceId">>,
  options: { rejectInactiveService?: boolean; checkServiceStaff?: boolean; checkExternalCalendar?: boolean } = {},
) {
  const [existing, services, staffList, workingHours] = await Promise.all([
    getServerAppointmentsRepository(session.workspaceId).list(),
    getServerServicesRepository(session.workspaceId).list(),
    getServerStaffRepository(session.workspaceId).list(),
    getServerWorkingHours(session.workspaceId),
  ]);

  const service =
    services.find((s) => (candidate.serviceId ? s.id === candidate.serviceId : s.name === candidate.service)) ??
    ({ id: candidate.serviceId ?? "", name: candidate.service, durationMinutes: candidate.durationMinutes } as const);
  // A new booking (or a changed service) must not use an archived service.
  if (options.rejectInactiveService && "active" in service && service.active === false) {
    throw new BusinessRuleError("This service is no longer offered.", "service_inactive");
  }
  const staff =
    staffList.find((s) => (candidate.staffId ? s.id === candidate.staffId : s.name === candidate.staff)) ??
    ({ id: candidate.staffId ?? candidate.staff, name: candidate.staff } as const);
  // The service's team restriction (`service_staff`; empty = everyone) — the same rule the
  // form (formStaff.ts) and Public Booking apply. Checked only when the person or the
  // service is new, so an old appointment keeps its person while edited.
  if (options.checkServiceStaff && "allowedStaffIds" in service && service.allowedStaffIds.length > 0 && !service.allowedStaffIds.includes(staff.id)) {
    throw new BusinessRuleError(`${candidate.staff} does not offer this service.`, "staff_not_allowed");
  }

  // External calendar busy time counts only when the slot itself changes (a
  // new appointment, another time/person/duration): editing notes or status of
  // an appointment that now overlaps a Google event must stay possible — the
  // owner decides about such conflicts, ServiceOS never acts on them.
  const external = options.checkExternalCalendar ? await externalBusyFor(session, staff, candidate.date, staffList) : {};

  // The SAME rule Public Booking uses (`checkSlotAvailable`): working hours,
  // staff and resource collisions with buffers, external busy time. The
  // database's exclusion constraints back it up if two requests race.
  const result = checkSlotAvailable({
    ...external,
    service: { ...service, durationMinutes: candidate.durationMinutes },
    staff,
    resourceId: candidate.resourceId,
    date: candidate.date,
    time: candidate.time,
    existingAppointments: existing,
    allServices: services,
    workingHours,
    ignoreAppointmentId: candidate.id,
  });
  if (result.available) return;

  if (result.reason === "staffConflict") {
    throw new BusinessRuleError(`${candidate.staff} already has an appointment at this time.`, "staff_conflict");
  }
  if (result.reason === "resourceConflict") {
    throw new BusinessRuleError("The selected resource is already booked at this time.", "resource_conflict");
  }
  if (result.reason === "externalBusy") {
    throw new BusinessRuleError(`${candidate.staff} is busy in their connected calendar at this time.`, "external_calendar_busy");
  }
  if (result.reason === "externalUnconfirmed") {
    throw new BusinessRuleError(
      `The connected calendar of ${candidate.staff} could not be checked right now. Try again, or disconnect it in Settings.`,
      "external_calendar_unconfirmed",
    );
  }
  throw new BusinessRuleError(
    `${candidate.staff} is not available at ${candidate.date} ${candidate.time} (${result.reason}).`,
    "outside_working_hours",
  );
}

/** Did the occupied slot change (time, person, length, service — anything that moves the busy window)? */
function slotChanged(before: Appointment, after: Appointment): boolean {
  return (
    before.date !== after.date ||
    before.time !== after.time ||
    before.durationMinutes !== after.durationMinutes ||
    (before.staffId ?? before.staff) !== (after.staffId ?? after.staff) ||
    (before.serviceId ?? before.service) !== (after.serviceId ?? after.service) ||
    // Re-activating a cancelled appointment books the slot again.
    (before.status === "cancelled" || before.status === "noShow") !== (after.status === "cancelled" || after.status === "noShow")
  );
}

/**
 * "Now" on the workspace wall clock. Demo workspaces: this machine's clock.
 * A REAL workspace whose time zone could not be read gets `null` (unknown) —
 * never the server clock (UTC on Vercel), which would shift "has it started?".
 */
async function workspaceNow(session: Session): Promise<WallNow | null> {
  if (isDemoWorkspaceSlug(session.workspaceId)) return wallNow(null);
  const tz = await getWorkspaceTimeZone(session);
  return tz ? wallNow(tz) : null;
}

/** Long before / after any appointment: a rule that holds for BOTH does not depend on the time. */
const NOTHING_STARTED: WallNow = { date: "0000-01-01", time: "00:00" };
const EVERYTHING_STARTED: WallNow = { date: "9999-12-31", time: "23:59" };

/** With an unknown "now", allow only what is allowed at any time (fail closed, never guess). */
function allowedWhateverTheTime(check: (now: WallNow) => boolean): boolean {
  return check(NOTHING_STARTED) && check(EVERYTHING_STARTED);
}

/** Server-side status rules (the UI shows only allowed actions, this is the authority). */
async function assertStatusChange(session: Session, before: Appointment, to: Appointment["status"]) {
  // Correcting a recorded outcome is not for every role (staff could otherwise rewrite history).
  if (isHistoryCorrection(before.status, to)) assertCan(session.role, "appointments.correct");
  const now = await workspaceNow(session);
  if (!now) {
    if (allowedWhateverTheTime((t) => checkStatusTransition(before, to, t).ok)) return;
    throw new BusinessRuleError("The workspace time zone could not be read; this status change depends on the time.", "invalid_status_transition");
  }
  const verdict = checkStatusTransition(before, to, now);
  if (verdict.ok) return;
  throw new BusinessRuleError(`Status change ${before.status} -> ${to} is not allowed (${verdict.reason}).`, "invalid_status_transition");
}

/**
 * Tells the client by e-mail what the business just did. `before` is null for a new appointment.
 * Read with the signed-in user's own client (RLS); past, private and address-less ones are skipped there.
 */
function mailClientAboutChange(session: Session, before: Appointment | null, after: Appointment | undefined): void {
  if (!after || isDemoWorkspaceSlug(session.workspaceId)) return;
  const moved = before !== null && (before.date !== after.date || before.time !== after.time);
  let type: BookingMailType | null = null;
  if (after.status === "confirmed" && before?.status !== "confirmed") {
    // Undoing an arrival / completion mark is not news for the client.
    if (!before || before.status === "pending" || before.status === "cancelled") type = "BOOKING_CONFIRMED";
  } else if (after.status === "cancelled") {
    if (before && activeStatuses.has(before.status)) type = "BOOKING_CANCELLED";
  }
  if (!type && moved && activeStatuses.has(after.status)) type = "BOOKING_RESCHEDULED";
  if (!type) return;
  queueBookingMails(createSupabaseServerClient, [
    { type, audience: "client", appointmentId: after.id, ...(moved && before ? { previous: { date: before.date, time: before.time } } : {}) },
  ]);
}

/** A database-level collision (two requests raced past the check above) is the same business rule. */
async function writeOrConflict<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof RepositoryConflictError) {
      throw new BusinessRuleError("This time was just taken.", "staff_conflict");
    }
    throw error;
  }
}

/** Who initiated the change, for the audit log. The AI assistant passes "assistant" after the user pressed Confirm. */
export interface ChangeOptions {
  source?: "user" | "assistant";
}

export async function createAppointment(
  session: Session,
  input: CreateAppointmentInput,
  options: ChangeOptions = {},
): Promise<Appointment> {
  assertCan(session.role, "appointments.create");
  const data = createAppointmentSchema.parse(input);
  const now = await workspaceNow(session);
  if (now ? !checkInitialStatus(data, data.status, now) : !allowedWhateverTheTime((t) => checkInitialStatus(data, data.status, t))) {
    throw new BusinessRuleError(`Status ${data.status} is not allowed for this appointment time.`, "invalid_status_transition");
  }

  await checkBusinessRules(session, {
    id: "new",
    staff: data.staff,
    staffId: data.staffId,
    serviceId: data.serviceId,
    resourceId: data.resourceId,
    date: data.date,
    time: data.time,
    durationMinutes: data.durationMinutes,
    service: data.service,
  }, { checkServiceStaff: true, rejectInactiveService: true, checkExternalCalendar: true });

  const draft: Appointment = {
    ...data,
    id: crypto.randomUUID(),
    seriesId: data.seriesId ?? null,
    recurrence: data.recurrence ?? null,
  };

  const repo = getServerAppointmentsRepository(session.workspaceId);
  // Real repositories assign the stable id themselves; use what they return.
  const appointment = await writeOrConflict(() => repo.create(draft));

  await auditLog(session, {
    action: "created",
    entityType: "appointment",
    entityId: appointment.id,
    summary: `${appointment.service} · ${appointment.date} ${appointment.time}`,
    source: options.source ?? "user",
  });

  mailClientAboutChange(session, null, appointment);
  return appointment;
}

export async function updateAppointment(
  session: Session,
  id: string,
  input: UpdateAppointmentInput,
): Promise<Appointment | undefined> {
  assertCan(session.role, "appointments.edit");
  const patch = updateAppointmentSchema.parse(input);

  const repo = getServerAppointmentsRepository(session.workspaceId);
  const before = await repo.get(id);
  if (!before) return undefined;

  const merged = { ...before, ...patch };
  const statusChanged = patch.status !== undefined && patch.status !== before.status;
  if (statusChanged) await assertStatusChange(session, before, patch.status!);
  // The occupied slot changes when the time / person / length / service changes, or a
  // non-active appointment becomes active again. A pure outcome change (completed,
  // no-show, cancelled) or a notes/paid edit frees or keeps the slot and needs no check.
  const occupiesNewSlot =
    merged.date !== before.date ||
    merged.time !== before.time ||
    merged.durationMinutes !== before.durationMinutes ||
    (merged.staffId ?? merged.staff) !== (before.staffId ?? before.staff) ||
    (merged.serviceId ?? merged.service) !== (before.serviceId ?? before.service) ||
    merged.resourceId !== before.resourceId ||
    (activeStatuses.has(merged.status) && !activeStatuses.has(before.status));
  if (occupiesNewSlot && activeStatuses.has(merged.status)) await checkBusinessRules(session, {
    id,
    staff: merged.staff,
    staffId: merged.staffId,
    serviceId: merged.serviceId,
    resourceId: merged.resourceId,
    date: merged.date,
    time: merged.time,
    durationMinutes: merged.durationMinutes,
    service: merged.service,
  }, {
    // Editing an old appointment keeps its (possibly archived) service; only picking another one is checked.
    rejectInactiveService: merged.serviceId !== before.serviceId || merged.service !== before.service,
    // Likewise the person / service pairing is checked only when one of them changes.
    checkServiceStaff:
      (merged.staffId ?? merged.staff) !== (before.staffId ?? before.staff) ||
      (merged.serviceId ?? merged.service) !== (before.serviceId ?? before.service),
    checkExternalCalendar: slotChanged(before, merged),
  });

  const updated = await writeOrConflict(() => repo.update(id, patch));

  await auditLog(session, {
    action: statusChanged ? "statusChanged" : "updated",
    entityType: "appointment",
    entityId: id,
    summary: statusChanged
      ? // A change away from an outcome (completed / no-show / cancelled) is a correction of a wrong mark.
        `Status: ${before.status} → ${patch.status}${HISTORY_STATUSES.has(before.status) || before.status === "cancelled" ? " (correction)" : ""}`
      : "Appointment updated",
    source: "user",
  });

  mailClientAboutChange(session, before, updated);
  return updated;
}

export async function moveAppointment(
  session: Session,
  input: MoveAppointmentInput,
  options: ChangeOptions = {},
): Promise<Appointment | undefined> {
  assertCan(session.role, "appointments.edit");
  const { id, date, time } = moveAppointmentSchema.parse(input);

  const repo = getServerAppointmentsRepository(session.workspaceId);
  const before = await repo.get(id);
  if (!before) return undefined;
  // Only an upcoming active appointment can be moved; a past outcome stays where it happened.
  if (!activeStatuses.has(before.status) || HISTORY_STATUSES.has(before.status)) {
    throw new BusinessRuleError("Only upcoming active appointments can be moved.", "invalid_status_transition");
  }

  await checkBusinessRules(session, { ...before, id, date, time }, { checkExternalCalendar: slotChanged(before, { ...before, date, time }) });

  const updated = await writeOrConflict(() => repo.update(id, { date, time }));

  await auditLog(session, {
    action: "moved",
    entityType: "appointment",
    entityId: id,
    summary: `${before.time} → ${time} (${date})`,
    source: options.source ?? "user",
  });

  mailClientAboutChange(session, before, updated);
  return updated;
}

export async function cancelAppointment(
  session: Session,
  id: string,
  options: ChangeOptions = {},
): Promise<Appointment | undefined> {
  assertCan(session.role, "appointments.cancel");
  const repo = getServerAppointmentsRepository(session.workspaceId);
  const before = await repo.get(id);
  if (!before) return undefined;
  if (before.status === "cancelled") return before;
  await assertStatusChange(session, before, "cancelled");

  const updated = await repo.update(id, { status: "cancelled" });

  await auditLog(session, {
    action: "cancelled",
    entityType: "appointment",
    entityId: id,
    summary: `${before.service} · ${before.date} ${before.time}`,
    source: options.source ?? "user",
  });

  mailClientAboutChange(session, before, updated);
  return updated;
}

export type { DeleteBlocker };

/**
 * Why an appointment must NOT be physically deleted (empty = it may be deleted).
 * Physical deletion is only for appointments created by mistake inside the
 * business app; everything that happened or that a client knows about stays as
 * a record with its status (cancel / no-show instead). Migration 0027 adds the
 * same guard in the database (`guard_appointment_delete`), which also sees
 * private invoices and client-account links that RLS hides from this check.
 */
export async function getDeleteBlockers(session: Session, appt: Appointment): Promise<DeleteBlocker[]> {
  const blockers: DeleteBlocker[] = [];
  if (!can(session.role, "settings.manage")) blockers.push("not_permitted"); // owner / admin only
  if (HISTORY_STATUSES.has(appt.status)) blockers.push("has_history");
  if (isDemoWorkspaceSlug(session.workspaceId)) return blockers;
  const client = await createSupabaseServerClient();
  const [row, invoice, waiting] = await Promise.all([
    client.from("appointments").select("source").eq("id", appt.id).eq("workspace_id", session.workspaceId).maybeSingle(),
    client.from("invoices").select("id").eq("workspace_id", session.workspaceId).eq("appointment_id", appt.id).limit(1),
    client.from("waiting_list").select("id").eq("workspace_id", session.workspaceId).eq("booked_appointment_id", appt.id).limit(1),
  ]);
  if (row.error || invoice.error || waiting.error) throw new BusinessRuleError("Could not check what depends on this appointment.", "delete_not_allowed");
  if ((row.data as { source?: string } | null)?.source !== "user") blockers.push("online_booking");
  if ((invoice.data as unknown[] | null)?.length) blockers.push("invoice");
  if ((waiting.data as unknown[] | null)?.length) blockers.push("waiting_list");
  return blockers;
}

export async function getAppointmentDeleteBlockers(session: Session, id: string): Promise<DeleteBlocker[]> {
  assertCan(session.role, "appointments.view");
  const appt = await getServerAppointmentsRepository(session.workspaceId).get(id);
  if (!appt) return ["not_permitted"];
  return getDeleteBlockers(session, appt);
}

export async function removeAppointment(session: Session, id: string): Promise<void> {
  assertCan(session.role, "appointments.cancel");
  const repo = getServerAppointmentsRepository(session.workspaceId);
  const before = await repo.get(id);
  if (!before) return;
  const blockers = await getDeleteBlockers(session, before);
  if (blockers.includes("not_permitted")) throw new PermissionDeniedError(session.role, "settings.manage");
  if (blockers.length > 0) {
    throw new BusinessRuleError(`This appointment cannot be deleted (${blockers.join(", ")}); cancel it instead.`, "delete_not_allowed");
  }
  await repo.remove(id);
  await auditLog(session, {
    action: "deleted",
    entityType: "appointment",
    entityId: id,
    summary: `${before.service} · ${before.date} ${before.time}`,
    source: "user",
  });
}
