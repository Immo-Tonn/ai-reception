import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { OnboardingWizard } from "./OnboardingWizard";

export async function generateMetadata(): Promise<Metadata> {
  const { signup } = getMessages(await getRequestLocale());
  return { title: `${signup.title} — LiveTermin` };
}

export default async function OnboardingPage() {
  const locale = await getRequestLocale();
  const { onboarding } = getMessages(locale);

  return <OnboardingWizard messages={onboarding} />;
}
