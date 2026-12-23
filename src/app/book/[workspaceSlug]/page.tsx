import type { Metadata } from "next";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { loadPublicPageData } from "@/server/booking/pageData";
import { LanguageSwitcher } from "@/components/ui";
import { HelpLink } from "@/components/layout/HelpLink/HelpLink";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUserSafe } from "@/server/auth/supabaseBusinessAuth";
import { isClientCalendarConnected } from "@/server/clientAccount/pageData";
import { isFeatureEnabled } from "@/lib/config/features";
import { readAiConfig } from "@/server/ai/config";
import { findWorkspaceConfig } from "@/features/workspace/registry";
import { customerStaffLabel } from "@/features/staff/customerLabel";
import { parsePrefill } from "@/features/publicBooking/prefill";
import { BookingWizard } from "./BookingWizard";
import { PublicAssistant } from "./PublicAssistant";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { client } = getMessages(await getRequestLocale());
  return { title: `${client.bookAppointmentCta} — LiveTermin` };
}

export default async function PublicBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { workspaceSlug } = await params;
  // "Back to all businesses" only for visitors who came from the ServiceOS list.
  const query = await searchParams;
  const cameFromList = query.from === "client";
  const locale = await getRequestLocale();
  const { booking, client, publicAssistant } = getMessages(locale);
  // Unknown slug = 404 inside (never another business's catalog).
  const { branding, services, staff, profile, timezone, maxHorizonDays } = await loadPublicPageData(workspaceSlug);
  // A signed-in client whose calendar already subscribes gets "it will appear automatically"
  // instead of "add to calendar" buttons (no duplicates). Anonymous visitors: false.
  const user = isSupabaseConfigured() ? await getCurrentUserSafe() : null;
  const calendarConnected = user ? await isClientCalendarConnected(user.id) : false;

  // The booking helper: only for real businesses (demo presets have no backend), and only when switched on.
  const assistantEnabled = isFeatureEnabled("ai_public") && Boolean(readAiConfig()) && !findWorkspaceConfig(workspaceSlug);
  // A time proposed by the helper, validated against THIS business's catalog (anything off = ignored).
  const prefill = parsePrefill(query, { services, staff }, (name) =>
    customerStaffLabel(name, { businessName: branding.businessName, neutralLabel: client.specialistNeutral }),
  );

  return (
    <div className={styles.page}>
      <MeshBackground fixed />
      <BookingWizard
        key={prefill ? `${prefill.serviceId}|${prefill.staffId}|${prefill.date}|${prefill.time}` : "form"}
        prefill={prefill ?? undefined}
        workspaceSlug={workspaceSlug}
        locale={locale}
        booking={booking}
        client={client}
        branding={branding}
        profile={profile}
        timezone={timezone ?? null}
        maxHorizonDays={maxHorizonDays}
        services={services}
        staffList={staff}
        backToBusinessesHref={cameFromList ? "/client/book" : null}
        calendarConnected={calendarConnected}
        // Guide and language only (the theme follows the device).
        headerActions={
          <>
            <HelpLink href="/help/client" label={client.howToUse} newTab />
            <LanguageSwitcher currentLocale={locale} />
          </>
        }
      />
      {assistantEnabled && <PublicAssistant workspaceSlug={workspaceSlug} locale={locale} messages={publicAssistant} />}
      <PublicFooter />
    </div>
  );
}
