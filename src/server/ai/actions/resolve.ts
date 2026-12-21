import "server-only";
import type { Session } from "@/server/auth/session";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { PermissionDeniedError } from "@/server/permissions/roles";
import type { RateLimiter, RateLimitRule } from "@/server/ratelimit";
import { getServerServicesRepository, getServerStaffRepository } from "@/server/repository/registry";
import { cancelAppointment, createAppointment, moveAppointment } from "@/server/services/appointments.service";
import { BusinessRuleError } from "@/server/services/businessRuleError";
import { getClient } from "@/server/services/clients.service";
import type { AiActionStore, PendingActionRow } from "./store";
import { actionParamsSchemas } from "./types";

/** Pressing Confirm / Reject: a generous ceiling, the real brake is the one-time card. */
export const AI_ACTION_RULE = { scope: "ai_action_user", limit: 30, windowSeconds: 3600 } as const satisfies RateLimitRule;

export type ActionOutcome =
  | { status: "done" }
  | { status: "rejected" }
  /** Already handled, expired, or not this user's. The caller cannot tell which. */
  | { status: "gone" }
  | { status: "failed"; reason: "slot_taken" | "outside_hours" | "forbidden" | "not_found" | "not_allowed" | "error" };

export class ActionRefused extends Error {
  constructor(public code: "unavailable" | "forbidden" | "limit_reached") {
    super(code);
    this.name = "ActionRefused";
  }
}

export interface ResolveDeps {
  featureEnabled: boolean;
  store: AiActionStore;
  limiter: RateLimiter;
}

const SLOT_CODES = new Set(["staff_conflict", "resource_conflict", "external_calendar_busy", "external_calendar_unconfirmed"]);

function reasonOf(error: unknown): Extract<ActionOutcome, { status: "failed" }>["reason"] {
  if (error instanceof PermissionDeniedError) return "forbidden";
  if (error instanceof BusinessRuleError) {
    if (SLOT_CODES.has(error.code)) return "slot_taken";
    if (error.code === "outside_working_hours") return "outside_hours";
    return "not_allowed";
  }
  return "error";
}

/**
 * The user pressed Confirm or Reject on a card. The change is made HERE, by the existing appointment
 * service as the signed-in user (permission check, working hours, conflicts, audit log with source
 * "assistant"), never by the model. The one-time claim makes a double click or a replay harmless.
 */
export async function resolveAiAction(
  session: Session,
  input: { id: string; decision: "confirm" | "reject" },
  deps: ResolveDeps,
): Promise<ActionOutcome> {
  if (!deps.featureEnabled || isDemoWorkspaceSlug(session.workspaceId)) throw new ActionRefused("unavailable");
  if (session.role === "accountant") throw new ActionRefused("forbidden");
  const decision = await deps.limiter.hit(AI_ACTION_RULE, `${session.workspaceId}:${session.userId}`);
  if (!decision.allowed) throw new ActionRefused("limit_reached");

  const row = await deps.store.claim(input.id, session.workspaceId, session.userId, input.decision === "confirm" ? "confirmed" : "rejected");
  if (!row) return { status: "gone" };
  if (input.decision === "reject") return { status: "rejected" };

  try {
    await execute(session, row);
    return { status: "done" };
  } catch (error) {
    await deps.store.markFailed(row.id).catch(() => undefined);
    if (!(error instanceof BusinessRuleError || error instanceof PermissionDeniedError)) console.error("[ai action] failed:", error instanceof Error ? error.name : "unknown");
    return { status: "failed", reason: error instanceof NotFound ? "not_found" : reasonOf(error) };
  }
}

class NotFound extends Error {}

async function execute(session: Session, row: PendingActionRow): Promise<void> {
  const source = { source: "assistant" } as const;
  if (row.kind === "move_appointment") {
    const p = actionParamsSchemas.move_appointment.parse(row.params);
    if (!(await moveAppointment(session, { id: p.appointmentId, date: p.date, time: p.time }, source))) throw new NotFound();
    return;
  }
  if (row.kind === "cancel_appointment") {
    const p = actionParamsSchemas.cancel_appointment.parse(row.params);
    if (!(await cancelAppointment(session, p.appointmentId, source))) throw new NotFound();
    return;
  }
  const p = actionParamsSchemas.create_appointment.parse(row.params);
  const [client, services, staff] = await Promise.all([
    getClient(session, p.clientId),
    getServerServicesRepository(session.workspaceId).list(),
    getServerStaffRepository(session.workspaceId).list(),
  ]);
  const service = services.find((s) => s.id === p.serviceId);
  const person = staff.find((s) => s.id === p.staffId);
  if (!client || client.archivedAt || !service || !person) throw new NotFound();
  // Name, length and price come from the business's own records, never from the chat.
  await createAppointment(
    session,
    {
      client: client.name,
      clientId: client.id,
      service: service.name,
      serviceId: service.id,
      staff: person.name,
      staffId: person.id,
      resourceId: p.resourceId,
      date: p.date,
      time: p.time,
      durationMinutes: service.durationMinutes,
      price: service.price,
      currency: service.currency,
      notes: "",
      visibility: "normal",
      financialBucket: "main",
      status: "confirmed",
      paid: false,
    },
    source,
  );
}
