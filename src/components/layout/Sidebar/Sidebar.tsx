"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/ui";
import { getWorkspaceConfig, isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { useFeatureEnabled } from "@/features/workspace/FeatureFlags";
import { unreadLabel, useInboxUnread } from "@/features/inbox/InboxUnread";
import type { Locale, Messages } from "@/lib/i18n";
import styles from "./Sidebar.module.css";

interface NavEntry {
  key: keyof Messages["nav"];
  icon: IconName;
  segment: string;
}

const mainNav: NavEntry[] = [
  { key: "today", icon: "today", segment: "today" },
  { key: "calendar", icon: "calendar", segment: "calendar" },
  { key: "inbox", icon: "inbox", segment: "inbox" },
  { key: "clients", icon: "clients", segment: "clients" },
  { key: "work", icon: "work", segment: "work" },
  { key: "finance", icon: "finance", segment: "finance" },
  { key: "analytics", icon: "analytics", segment: "analytics" },
  { key: "assistant", icon: "assistant", segment: "assistant" },
];

export function Sidebar({
  workspaceSlug,
  locale,
  messages,
  appName,
}: {
  workspaceSlug: string;
  locale: Locale;
  messages: Messages["nav"];
  appName: string;
}) {
  const pathname = usePathname();
  const base = `/${workspaceSlug}`;
  const workspace = getWorkspaceConfig(workspaceSlug);
  const { count: unread } = useInboxUnread();
  const financeOn = useFeatureEnabled("finance");
  const analyticsOn = useFeatureEnabled("analytics");
  const aiOn = useFeatureEnabled("ai") || isDemoWorkspaceSlug(workspaceSlug);

  function isActive(segment: string) {
    return pathname === `${base}/${segment}` || pathname?.startsWith(`${base}/${segment}/`);
  }

  // Work's visibility/label live on WorkspaceConfig (§ single source of
  // truth) — a Salon simply omits it from `mainNav` instead of every nav
  // component branching on `workspaceSlug`.
  const visibleNav = mainNav.filter(
    (item) =>
      (item.key !== "work" || workspace.workEnabled !== false) &&
      (item.key !== "finance" || financeOn) &&
      (item.key !== "analytics" || analyticsOn) &&
      (item.key !== "assistant" || aiOn),
  );

  return (
    <aside className={styles.sidebar}>
      <div className={styles.logo}>
        <span className={styles.mark} />
        {appName}
      </div>

      <nav className={styles.nav} aria-label={messages.mainMenu}>
        {visibleNav.map((item) => (
          <Link
            key={item.segment}
            href={`${base}/${item.segment}`}
            className={`${styles.navItem} ${isActive(item.segment) ? styles.navItemActive : ""}`}
          >
            <span className={styles.navIcon}>
              <Icon name={item.icon} size={18} />
            </span>
            {item.key === "work" ? (workspace.workLabel?.[locale] ?? messages.work) : messages[item.key]}
            {item.key === "inbox" && unread > 0 && (
              <>
                <span className={styles.badge} aria-hidden="true">
                  {unreadLabel(unread)}
                </span>
                <span className="visually-hidden">, {messages.unreadCount.replace("{count}", String(unread))}</span>
              </>
            )}
          </Link>
        ))}
      </nav>

      <div className={styles.spacer} />

      <div className={styles.footNav}>
        <Link
          href={`${base}/settings`}
          className={`${styles.navItem} ${isActive("settings") ? styles.navItemActive : ""}`}
        >
          <span className={styles.navIcon}>
            <Icon name="settings" size={18} />
          </span>
          {messages.settings}
        </Link>
        <Link href="/help/business" className={styles.navItem}>
          <span className={styles.navIcon}>
            <Icon name="help" size={18} />
          </span>
          {messages.howToUse}
        </Link>
      </div>
    </aside>
  );
}
