import "server-only";
import { z } from "zod";
import type { Session } from "@/server/auth/session";
import {
  proposeCancelAppointment,
  proposeCreateAppointment,
  proposeMoveAppointment,
} from "../actions/propose";
import type { AiActionStore } from "../actions/store";
import type { ActionCard, ProposeResult } from "../actions/types";
import type { AiTool } from "../provider";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").describe("Day, YYYY-MM-DD (workspace local date)");
const time = z.string().regex(/^\d{2}:\d{2}$/, "HH:mm").describe("Start time HH:mm, exactly as findAvailableSlots returned it");
const appointmentId = z.string().trim().min(1).max(64).describe("The id of the appointment, as getAppointments returned it");

export interface ProposalTools {
  store: AiActionStore;
  /** Called with the card of every accepted proposal: the browser shows it. */
  onCard(card: ActionCard): void;
}

/** What the model learns: that a card is shown (or why not). Never more than that. */
function reply(result: ProposeResult, onCard: (card: ActionCard) => void) {
  if (!result.proposed) return { proposed: false, error: result.error, ...(result.hint ? { options: result.hint } : {}) };
  onCard(result.card);
  return {
    proposed: true,
    note: "A confirmation card is now shown to the user. Nothing has been changed yet. Tell the user to check the card and press Confirm.",
  };
}

/**
 * Tools that PROPOSE a change. They never change the calendar: each stores a one-time proposal and the
 * browser shows it as a card. Only the user's click on the card makes the server do it.
 */
export function createProposalTools(session: Session, { store, onCard }: ProposalTools): AiTool[] {
  const book: AiTool = {
    name: "proposeBookAppointment",
    description:
      "Propose booking a new appointment for an EXISTING client. Use only after findAvailableSlots showed the time is free. Shows a confirmation card; nothing is booked until the user confirms.",
    inputSchema: z.object({
      clientName: z.string().trim().min(1).max(200).describe("Full name of the client, exactly as the client search returned it"),
      serviceId: z.string().trim().min(1).max(64).describe("Service id from findAvailableSlots"),
      staffName: z.string().trim().min(1).max(100).describe("Team member, as findAvailableSlots returned the name"),
      date,
      time,
    }),
    async execute(raw) {
      const input = (book.inputSchema as z.ZodType<Parameters<typeof proposeCreateAppointment>[2]>).parse(raw);
      return reply(await proposeCreateAppointment(session, store, input), onCard);
    },
  };
  const move: AiTool = {
    name: "proposeMoveAppointment",
    description:
      "Propose moving an appointment to another free time (same service and team member). Use only after findAvailableSlots showed the new time is free. Shows a confirmation card; nothing moves until the user confirms.",
    inputSchema: z.object({ appointmentId, date, time }),
    async execute(raw) {
      const input = (move.inputSchema as z.ZodType<{ appointmentId: string; date: string; time: string }>).parse(raw);
      return reply(await proposeMoveAppointment(session, store, input), onCard);
    },
  };
  const cancel: AiTool = {
    name: "proposeCancelAppointment",
    description: "Propose cancelling an appointment. Shows a confirmation card; nothing is cancelled until the user confirms.",
    inputSchema: z.object({ appointmentId }),
    async execute(raw) {
      const input = (cancel.inputSchema as z.ZodType<{ appointmentId: string }>).parse(raw);
      return reply(await proposeCancelAppointment(session, store, input), onCard);
    },
  };
  return [book, move, cancel];
}
