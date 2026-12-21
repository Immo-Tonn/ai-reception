import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { loadPublicPageData } from "@/server/booking/pageData";
import { BookingWizard } from "../BookingWizard";

export async function generateMetadata(): Promise<Metadata> {
  const { client } = getMessages(await getRequestLocale());
  return { title: client.bookAppointmentCta };
}

/**
 * Chromeless variant for iframe embedding (§3). Same BookingWizard, same
 * client-side booking engine as the standalone page — only the
 * header/footer chrome differs, controlled by the `chromeless` prop.
 */
export default async function EmbeddedBookingPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const locale = await getRequestLocale();
  const { booking, client } = getMessages(locale);
  // Unknown slug = 404 inside (never another business's catalog).
  const { branding, services, staff, profile, timezone, maxHorizonDays } = await loadPublicPageData(workspaceSlug);

  return (
    <BookingWizard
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
      chromeless
    />
  );
}
