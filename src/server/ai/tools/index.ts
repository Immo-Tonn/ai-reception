import "server-only";
import type { Session } from "@/server/auth/session";
import { can } from "@/server/permissions/roles";
import type { AiTool } from "../provider";
import { createFindAvailableSlotsTool } from "./findAvailableSlots";
import { createGetAppointmentsTool } from "./getAppointments";
import { createSearchClientsTool } from "./searchClients";
import { createProposalTools, type ProposalTools } from "./proposeActions";

/** The tool set of this session: a tool the role may not use is not offered at all. Without `proposals` it is read-only. */
export function buildAssistantTools(session: Session, proposals?: ProposalTools): AiTool[] {
  const tools: AiTool[] = [];
  if (can(session.role, "appointments.view")) {
    tools.push(createGetAppointmentsTool(session), createFindAvailableSlotsTool(session));
  }
  if (can(session.role, "clients.view")) tools.push(createSearchClientsTool(session));
  if (proposals) {
    // "Propose" tools only for what the role may do in the calendar itself (a card the user could not confirm is pointless).
    const all = createProposalTools(session, proposals);
    const allowed: Record<string, Parameters<typeof can>[1]> = {
      proposeBookAppointment: "appointments.create",
      proposeMoveAppointment: "appointments.edit",
      proposeCancelAppointment: "appointments.cancel",
    };
    for (const tool of all) if (can(session.role, allowed[tool.name])) tools.push(tool);
  }
  return tools;
}
