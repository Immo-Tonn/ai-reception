import "server-only";
import { z } from "zod";
import type { Session } from "@/server/auth/session";
import { assertCan } from "@/server/permissions/roles";
import { listClients } from "@/server/services/clients.service";
import type { AiTool } from "../provider";

const MAX_RESULTS = 10;

export const searchClientsInput = z.object({
  query: z.string().trim().min(2).max(100).describe("Part of the client's name, e-mail or phone number"),
});

/**
 * Finds clients by name / e-mail / phone. At most 10, active clients only
 * (archived and anonymised ones are never returned). Whitelisted fields: no
 * notes, no custom fields, no visit history (it carries prices).
 */
export function createSearchClientsTool(session: Session): AiTool {
  return {
    name: "searchClients",
    description: "Find clients by name, e-mail or phone. Returns at most 10 matches with contact data and upcoming appointments.",
    inputSchema: searchClientsInput,
    async execute(raw) {
      assertCan(session.role, "clients.view");
      const { query } = searchClientsInput.parse(raw);
      const needle = query.toLowerCase();
      const digits = query.replace(/\D/g, "");
      const matches = (await listClients(session)).filter(
        (c) =>
          !c.archivedAt &&
          !c.anonymizedAt &&
          (c.name.toLowerCase().includes(needle) ||
            c.email.toLowerCase().includes(needle) ||
            (digits.length >= 3 && c.phone.replace(/\D/g, "").includes(digits))),
      );
      return {
        clients: matches.slice(0, MAX_RESULTS).map((c) => ({
          name: c.name,
          email: c.email,
          phone: c.phone,
          tags: c.tags,
          lastVisit: c.lastVisit,
          upcoming: c.upcoming.slice(0, 5).map((u) => ({ date: u.date, time: u.time, service: u.service })),
        })),
        total: matches.length,
        truncated: matches.length > MAX_RESULTS,
      };
    },
  };
}
