import { getMessages } from "@/lib/i18n";
import { MobileBackToToday } from "@/components/layout/MobileBackToToday/MobileBackToToday";
import { getRequestLocale } from "@/lib/i18n/next";
import { isFeatureEnabled } from "@/lib/config/features";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { readAiConfig } from "@/server/ai/config";
import { getSession } from "@/server/auth/session";
import { AssistantView, type AssistantMode } from "./AssistantView";

/**
 * demo      — the four demo workspaces: the scripted preview, no AI is ever called.
 * live      — a real workspace with the AI switched on (flag + key) and a role that may use it.
 * unavailable — everything else (flag off, no key, kill switch, accountant): a calm notice, no chat.
 */
async function resolveMode(workspaceSlug: string): Promise<AssistantMode> {
  if (isDemoWorkspaceSlug(workspaceSlug)) return "demo";
  if (!isFeatureEnabled("ai") || !readAiConfig()) return "unavailable";
  try {
    const session = await getSession(workspaceSlug);
    return session.role === "accountant" ? "unavailable" : "live";
  } catch {
    return "unavailable";
  }
}

export default async function AssistantPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const locale = await getRequestLocale();
  const { assistant, nav } = getMessages(locale);
  const mode = await resolveMode(workspaceSlug);

  return (
    <>
      <MobileBackToToday workspaceSlug={workspaceSlug} label={nav.today} />
      <AssistantView workspaceSlug={workspaceSlug} messages={assistant} mode={mode} />
    </>
  );
}
