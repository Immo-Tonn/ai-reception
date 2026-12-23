import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { buildBookingDistribution } from "@/features/distribution/urls";
import { getPublicBaseUrl } from "@/lib/config/publicBaseUrl";
import { helpTexts } from "@/content/help/texts";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { getSession, UnauthenticatedError, WorkspaceAccessError } from "@/server/auth/session";
import { OnboardingWizard } from "../OnboardingWizard";

export async function generateMetadata(): Promise<Metadata> {
  const { signup } = getMessages(await getRequestLocale());
  return { title: `${signup.title} — LiveTermin` };
}

/** Onboarding for a just-created REAL workspace; only its signed-in member may open it. */
export default async function WorkspaceOnboardingPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  if (isDemoWorkspaceSlug(workspaceSlug)) notFound();

  let failure: "signin" | "missing" | null = null;
  try {
    await getSession(workspaceSlug);
  } catch (error) {
    if (error instanceof UnauthenticatedError) failure = "signin";
    else if (error instanceof WorkspaceAccessError) failure = "missing";
    else throw error;
  }
  if (failure === "signin") redirect("/login");
  if (failure === "missing") notFound();

  const locale = await getRequestLocale();
  const { onboarding, settings } = getMessages(locale);
  const { copy, copied, copyFailed } = settings.onlineBooking;
  const { baseUrl } = getPublicBaseUrl((await headers()).get("host"));
  return (
    <OnboardingWizard
      messages={onboarding}
      copyLabels={{ copy, copied, copyFailed }}
      locale={locale}
      workspaceSlug={workspaceSlug}
      helpLabel={helpTexts[locale].link}
      bookingUrl={baseUrl ? buildBookingDistribution(baseUrl, workspaceSlug).bookingUrl : null}
    />
  );
}
