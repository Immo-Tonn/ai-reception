import type { Locale } from "@/lib/i18n";

/**
 * Channels the architecture is prepared for. Real e-mail goes through
 * `src/server/notifications` (Resend); demo workspaces use the Console/Mock
 * adapter. SMS / PUSH / IN_APP have no real adapter yet.
 */
export type NotificationChannel = "EMAIL" | "SMS" | "PUSH" | "IN_APP";

export type NotificationEventType =
  /** Booked online, the business still has to confirm. */
  | "BOOKING_REQUESTED"
  | "BOOKING_CONFIRMED"
  | "BOOKING_RESCHEDULED"
  | "BOOKING_CANCELLED"
  /** Template foundation only — there is NO scheduler yet; it arrives
   * with the backend (Supabase) and nothing emits this event today. */
  | "BOOKING_REMINDER";

/**
 * Everything a client-facing booking notification may contain — and
 * nothing more. Built explicitly (never by spreading an Appointment) so
 * internal notes, visibility, financial bucket, price/paid state and
 * other private business metadata can never leak into a message sent
 * to a client (§ see `buildBookingPayload`).
 */
export interface BookingNotificationPayload {
  workspaceSlug: string;
  businessName: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  serviceName: string;
  /** ISO date, e.g. "2026-09-29". */
  date: string;
  /** "HH:mm". */
  time: string;
  staffName: string;
  appointmentId: string;
  /** Before a reschedule. */
  previous?: { date: string; time: string };
  /** The business still has to confirm this appointment. */
  awaitingConfirmation?: boolean;
  /** First appointment of a recurring series (only this one is announced). */
  recurring?: boolean;
  /** How the client reaches the business (its public profile). */
  businessAddress?: string;
  businessPhone?: string;
  businessEmail?: string;
  /** Button target: the calendar entry (business) or the booking page (client). */
  actionUrl?: string;
  /** Public address of the app, for the legal links in the footer. */
  baseUrl?: string;
}

export type NotificationAudience = "client" | "business";

export interface NotificationEvent {
  type: NotificationEventType;
  payload: BookingNotificationPayload;
  locale: Locale;
  /** Who reads it. Default "client". */
  audience?: NotificationAudience;
  /** E-mail recipient when it is not the client (the business owner). */
  to?: string;
  replyTo?: string;
}

/** Per-person channel preferences — foundation, no Settings UI yet. */
export interface NotificationPreferences {
  email: boolean;
  sms: boolean;
  push: boolean;
}

/** A message already rendered for one channel, ready for a provider. */
export interface RenderedNotification {
  channel: NotificationChannel;
  event: NotificationEvent;
  /** Recipient address for the channel (email address / phone number). */
  to: string;
  subject?: string;
  /** Plain-text body (always present). */
  text: string;
  /** Optional HTML body (email only). */
  html?: string;
  replyTo?: string;
}

export interface NotificationSendResult {
  channel: NotificationChannel;
  ok: boolean;
  /**
   * Whether a real message actually left the system. The Console/Mock
   * provider returns `ok: true, delivered: false` — it proved the flow,
   * it did NOT send anything — so the UI must never claim "email sent"
   * based on `ok` alone.
   */
  delivered: boolean;
  error?: string;
}
