import { z } from "zod";

/** The three changes the assistant may propose. Everything else stays in the calendar. */
export const AI_ACTION_KINDS = ["create_appointment", "move_appointment", "cancel_appointment"] as const;
export type AiActionKind = (typeof AI_ACTION_KINDS)[number];

const id = z.string().min(1).max(64);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);

/**
 * What is stored for a proposal: references and the wanted time only. No chat text, no names,
 * no prices — names and prices are read again from the database when the user confirms.
 */
export const actionParamsSchemas = {
  create_appointment: z
    .object({ clientId: id, serviceId: id, staffId: id, resourceId: id.nullable(), date, time })
    .strict(),
  move_appointment: z.object({ appointmentId: id, date, time }).strict(),
  cancel_appointment: z.object({ appointmentId: id }).strict(),
} as const;

export type AiActionParams = {
  [K in AiActionKind]: z.infer<(typeof actionParamsSchemas)[K]>;
};

/**
 * What the browser shows on the confirmation card. Plain facts for the user, who may see this
 * appointment anyway — never money, never notes. Formatting (language, date style) is the UI's job.
 */
export interface ActionCard {
  id: string;
  kind: AiActionKind;
  /** ISO time after which the card no longer works. */
  expiresAt: string;
  client: string;
  service: string;
  staff: string;
  date: string;
  time: string;
  /** Move only: where the appointment is now. */
  fromDate?: string;
  fromTime?: string;
}

/** Why a proposal was refused before a card was made. Returned to the model, which explains it to the user. */
export type ProposalError =
  | "client_not_found"
  | "client_ambiguous"
  | "service_not_found"
  | "staff_not_found"
  | "staff_ambiguous"
  | "appointment_not_found"
  | "appointment_not_changeable"
  | "slot_not_free"
  | "too_many_open_proposals"
  | "timezone_unknown"
  | "unavailable";

export type ProposeResult =
  | { proposed: true; card: ActionCard }
  | { proposed: false; error: ProposalError; hint?: string[] };
