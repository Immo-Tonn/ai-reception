import { notFound, redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar/Sidebar";
import { BottomNav } from "@/components/layout/BottomNav/BottomNav";
import { BusyBar } from "@/components/layout/BusyBar/BusyBar";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher/WorkspaceSwitcher";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession, UnauthenticatedError, WorkspaceAccessError } from "@/server/auth/session";
import { loadWorkspaceCatalog } from "@/server/services/workspaceCatalog.service";
import { listMyWorkspaces, type MyWorkspace } from "@/server/services/myWorkspaces.service";
import { WorkspaceCatalogProvider, type WorkspaceCatalogData } from "@/features/workspace/WorkspaceCatalog";
import { getFeatureFlags } from "@/lib/config/features";
import { WorkBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { InboxUnreadProvider } from "@/features/inbox/InboxUnread";
import { getInboxUnreadCount } from "@/server/services/inbox.service";
import { FeatureFlagsProvider } from "@/features/workspace/FeatureFlags";
import styles from "./layout.module.css";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const isDemo = isDemoWorkspaceSlug(workspaceSlug);

  // Demo workspaces are public. A real workspace is only for its signed-in
  // members: not signed in -> /login; signed in but not a member, unknown
  // slug, or Supabase not configured -> 404 (never confirm it exists).
  let catalog: WorkspaceCatalogData | null = null;
  let myWorkspaces: MyWorkspace[] = [];
  let unread = 0;
  if (!isDemo) {
    if (!isSupabaseConfigured()) notFound();
    let failure: "signin" | "missing" | null = null;
    try {
      const session = await getSession(workspaceSlug);
      catalog = await loadWorkspaceCatalog(session, workspaceSlug);
      [myWorkspaces, unread] = await Promise.all([
        listMyWorkspaces(), // the switcher: only workspaces this user is a member of
        getInboxUnreadCount(session).catch(() => 0), // a missing number must not break the page
      ]);
    } catch (error) {
      if (error instanceof UnauthenticatedError) failure = "signin";
      else if (error instanceof WorkspaceAccessError) failure = "missing";
      else throw error;
    }
    if (failure === "signin") redirect("/login");
    if (failure === "missing") notFound();
  }

  const locale = await getRequestLocale();
  const { nav, common, quickCreate } = getMessages(locale);

  const shell = (
    <FeatureFlagsProvider value={getFeatureFlags()}>
    <InboxUnreadProvider key={workspaceSlug} workspaceSlug={workspaceSlug} initial={unread}>
    <div className={styles.shell}>
      <WorkBackground />
      <BusyBar />
      <Sidebar workspaceSlug={workspaceSlug} locale={locale} messages={nav} appName={common.appName} />
      <div className={styles.content}>
        <header className={styles.topBar}>
          <WorkspaceSwitcher currentSlug={workspaceSlug} workspaces={myWorkspaces} />
          {/* Phones: language and theme live in Settings (one compact header row). */}
          <div className={styles.topBarPreferences}>
            <Preferences />
          </div>
        </header>
        {children}
      </div>
      <BottomNav workspaceSlug={workspaceSlug} nav={nav} quickCreate={quickCreate} />
    </div>
    </InboxUnreadProvider>
    </FeatureFlagsProvider>
  );

  return catalog ? <WorkspaceCatalogProvider value={catalog}>{shell}</WorkspaceCatalogProvider> : shell;
}
