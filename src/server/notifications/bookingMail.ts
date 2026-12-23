import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { createNotificationService, type NotificationService } from "@/features/notifications/notificationService";
import type { NotificationAudience, NotificationEventType } from "@/features/notifications/types";
import { customerStaffLabel } from "@/features/staff/customerLabel";
import { getPublicBaseUrl } from "@/lib/config/publicBaseUrl";
import { isLocale, type Locale } from "@/lib/i18n/locales";
import { instantToWall, isValidTimeZone } from "@/lib/time/zonedTime";
import { notify, serverAlert } from "@/server/monitoring/alerts";
import { getRateLimiter, type RateLimiter } from "@/server/ratelimit";
import { createResendProvider, readMailConfig } from "./resendProvider";

/**
 * E-mails about appointments of REAL businesses: to the client and, for what a client does online, to
 * the owner. They go out after the answer to the user and can never fail or delay a booking. Off until
 * RESEND_API_KEY and BOOKING_EMAIL_FROM are set.
 *
 * `db` decides what is readable: the signed-in user's client on business paths (RLS), the service role
 * only on the public booking / client account paths that already use it.
 */
export type BookingMailType = Exclude<NotificationEventType, "BOOKING_REMINDER">;

export interface BookingMail {
  type: BookingMailType;
  audience: NotificationAudience;
  appointmentId: string;
  /** Wall-clock time before a reschedule. */
  previous?: { date: string; time: string };
}

export interface BookingMailDeps {
  db: SupabaseClient;
  service: NotificationService;
  rateLimiter: RateLimiter;
  baseUrl: string | null;
  now?: () => Date;
}

/** The booking form is public: nobody can use it to flood somebody else's mailbox. */
const PER_RECIPIENT = {
  client: { scope: "booking_mail_client", limit: 15, windowSeconds: 86_400 },
  business: { scope: "booking_mail_business", limit: 200, windowSeconds: 86_400 },
};

/** Clients of appointments entered by the business have no stored language. */
const FALLBACK_LOCALE: Locale = "de";

/**
 * A name is typed by a stranger and lands in somebody's mailbox: anything that is not plainly a name
 * (links, digits, very long text) is left out instead of being delivered.
 */
export function safePersonName(name: string | null | undefined): string {
  const value = (name ?? "").trim();
  if (value.length > 60 || /\.\S/.test(value)) return "";
  return /^\p{L}[\p{L}\p{M}'’.\-\s]*$/u.test(value) ? value : "";
}

interface AppointmentRow {
  id: string;
  workspace_id: string;
  client_id: string | null;
  service_id: string | null;
  staff_id: string | null;
  series_id: string | null;
  starts_at: string;
  status: string;
  visibility: string;
  client_locale?: string | null;
}

const COLUMNS = "id,workspace_id,client_id,service_id,staff_id,series_id,starts_at,status,visibility";

async function loadAppointment(db: SupabaseClient, id: string): Promise<AppointmentRow | null> {
  const full = await db.from("appointments").select(`${COLUMNS},client_locale`).eq("id", id).maybeSingle();
  if (!full.error) return full.data as AppointmentRow | null;
  // Migration 0038 not applied yet: same e-mail, default language.
  const basic = await db.from("appointments").select(COLUMNS).eq("id", id).maybeSingle();
  if (basic.error) throw new Error("mail_load_failed");
  return basic.data as AppointmentRow | null;
}

/** The owner's address and language. Needs a client that may read the workspace's members. */
export async function loadOwner(db: SupabaseClient, workspaceId: string): Promise<{ email: string; locale: Locale } | null> {
  const member = await db
    .from("workspace_members")
    .select("profile_id")
    .eq("workspace_id", workspaceId)
    .eq("role", "owner")
    .order("created_at", { ascending: true })
    .limit(1);
  const profileId = (member.data as { profile_id: string }[] | null)?.[0]?.profile_id;
  if (!profileId) return null;
  const profile = await db.from("profiles").select("email,locale").eq("id", profileId).maybeSingle();
  const row = profile.data as { email: string | null; locale: string | null } | null;
  return row?.email ? { email: row.email, locale: isLocale(row.locale ?? undefined) ? (row.locale as Locale) : FALLBACK_LOCALE } : null;
}

/** `false` = deliberately not sent (no address, private, past, limit). Throws only when the data cannot be read. */
export async function sendBookingMail(deps: BookingMailDeps, mail: BookingMail): Promise<boolean> {
  const { db } = deps;
  const appt = await loadAppointment(db, mail.appointmentId);
  if (!appt) return false;
  // Private appointments are the owner's own business; the past needs no e-mail.
  if (appt.visibility !== "normal") return false;
  if (new Date(appt.starts_at).getTime() <= (deps.now?.() ?? new Date()).getTime()) return false;

  const byId = (table: string, columns: string, id: string | null) =>
    id ? db.from(table).select(columns).eq("id", id).maybeSingle() : Promise.resolve({ data: null, error: null });
  const [workspaceRes, clientRes, serviceRes, staffRes] = await Promise.all([
    byId("workspaces", "slug,name,phone,email,timezone,address_line1,postal_code,city", appt.workspace_id),
    byId("clients", "name,email", appt.client_id),
    byId("services", "name", appt.service_id),
    byId("staff_profiles", "name", appt.staff_id),
  ]);
  if (workspaceRes.error || clientRes.error || serviceRes.error || staffRes.error) throw new Error("mail_load_failed");
  const workspace = workspaceRes.data as { slug: string; name: string; phone: string | null; email: string | null; timezone: string | null; address_line1: string | null; postal_code: string | null; city: string | null } | null;
  const client = clientRes.data as { name: string; email: string | null } | null;
  if (!workspace) return false;

  // Of a recurring series only the first appointment is announced, not every date.
  let recurring = false;
  if (appt.series_id && mail.type === "BOOKING_CONFIRMED") {
    const earlier = await db.from("appointments").select("id").eq("series_id", appt.series_id).lt("starts_at", appt.starts_at).limit(1);
    if ((earlier.data as unknown[] | null)?.length) return false;
    recurring = true;
  }

  const owner = mail.audience === "business" ? await loadOwner(db, appt.workspace_id) : null;
  const to = (mail.audience === "business" ? owner?.email : client?.email)?.trim().toLowerCase();
  if (!to) return false;
  if (!(await deps.rateLimiter.hit(PER_RECIPIENT[mail.audience], to)).allowed) return false;

  const zone = workspace.timezone && isValidTimeZone(workspace.timezone) ? workspace.timezone : "Europe/Berlin";
  const { date, time } = instantToWall(appt.starts_at, zone);
  const locale = owner?.locale ?? (isLocale(appt.client_locale ?? undefined) ? (appt.client_locale as Locale) : FALLBACK_LOCALE);
  const base = deps.baseUrl;
  const actionUrl = !base
    ? undefined
    : mail.audience === "business"
      ? `${base}/${workspace.slug}/calendar?date=${date}&appointment=${appt.id}`
      : `${base}/book/${workspace.slug}`;

  const address = [workspace.address_line1, [workspace.postal_code, workspace.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  const { results } = await deps.service.notify({
    type: mail.type,
    audience: mail.audience,
    locale,
    to,
    ...(mail.audience === "client" && workspace.email ? { replyTo: workspace.email } : {}),
    payload: {
      workspaceSlug: workspace.slug,
      businessName: workspace.name,
      clientName: safePersonName(client?.name),
      clientEmail: client?.email ?? "",
      serviceName: (serviceRes.data as { name: string } | null)?.name ?? "—",
      staffName: customerStaffLabel((staffRes.data as { name: string } | null)?.name, { businessName: workspace.name, neutralLabel: "—" }),
      date,
      time,
      appointmentId: appt.id,
      ...(mail.previous ? { previous: mail.previous } : {}),
      ...(appt.status === "pending" ? { awaitingConfirmation: true } : {}),
      ...(recurring ? { recurring: true } : {}),
      ...(address ? { businessAddress: address } : {}),
      ...(workspace.phone ? { businessPhone: workspace.phone } : {}),
      ...(workspace.email ? { businessEmail: workspace.email } : {}),
      ...(actionUrl ? { actionUrl } : {}),
      ...(base ? { baseUrl: base } : {}),
    },
  });
  const failed = results.find((r) => !r.ok);
  if (failed) throw new Error(failed.error ?? "mail_unknown");
  return results.some((r) => r.delivered);
}

export function bookingMailEnabled(): boolean {
  return readMailConfig() !== null;
}

/** Sends after the response. Never throws; a failure is logged (code only) and reported to the operator. */
export function queueBookingMails(getDb: () => SupabaseClient | Promise<SupabaseClient>, mails: BookingMail[]): void {
  const config = readMailConfig();
  if (!config || mails.length === 0) return;
  const run = async () => {
    for (const mail of mails) {
      try {
        await sendBookingMail(
          {
            db: await getDb(),
            service: createNotificationService({ providers: [createResendProvider(config)], reporter: () => {} }),
            rateLimiter: getRateLimiter(),
            baseUrl: getPublicBaseUrl().baseUrl,
          },
          mail,
        );
      } catch (error) {
        const code = error instanceof Error && error.message.startsWith("mail_") ? error.message : "mail_unknown";
        console.error("[booking mail]", mail.type, mail.audience, code);
        await notify(serverAlert(new Error(code), "booking e-mail"));
      }
    }
  };
  try {
    after(run);
  } catch {
    // Outside a request (scripts, tests): send right away.
    void run();
  }
}
