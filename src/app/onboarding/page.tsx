import { redirect } from "next/navigation";

/** Onboarding belongs to a real workspace (`/onboarding/[workspaceSlug]`), which sign-up creates. */
export default function OnboardingPage() {
  redirect("/signup");
}
