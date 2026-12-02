import "server-only";
import type { Session } from "@/server/auth/session";
import { can } from "@/server/permissions/roles";
import type { AiTool } from "../provider";
import { createFindAvailableSlotsTool } from "./findAvailableSlots";
import { createGetAppointmentsTool } from "./getAppointments";
import { createSearchClientsTool } from "./searchClients";

/** The read-only tool set of this session: a tool the role may not use is not offered at all. */
export function buildAssistantTools(session: Session): AiTool[] {
  const tools: AiTool[] = [];
  if (can(session.role, "appointments.view")) {
    tools.push(createGetAppointmentsTool(session), createFindAvailableSlotsTool(session));
  }
  if (can(session.role, "clients.view")) tools.push(createSearchClientsTool(session));
  return tools;
}
