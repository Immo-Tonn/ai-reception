"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/ui";
import { unreadLabel, useInboxUnread } from "@/features/inbox/InboxUnread";
import type { Messages } from "@/lib/i18n";
import { QuickCreateSheet } from "./QuickCreateSheet";
import styles from "./BottomNav.module.css";

interface NavEntry {
  key: keyof Messages["nav"];
  icon: IconName;
  segment: string;
}

const items: NavEntry[] = [
  { key: "today", icon: "today", segment: "today" },
  { key: "calendar", icon: "calendar", segment: "calendar" },
  { key: "inbox", icon: "inbox", segment: "inbox" },
  { key: "more", icon: "more", segment: "more" },
];

/** Sections reachable only through the "More" page: More stays highlighted for them. */
export const MORE_CHILD_SEGMENTS = [
  "clients",
  "work",
  "finance",
  "waiting-list",
  "analytics",
  "assistant",
  "settings",
];

export function BottomNav({
  workspaceSlug,
  nav,
  quickCreate,
}: {
  workspaceSlug: string;
  nav: Messages["nav"];
  quickCreate: Messages["quickCreate"];
}) {
  const pathname = usePathname();
  const base = `/${workspaceSlug}`;
  const [createOpen, setCreateOpen] = useState(false);
  const { count: unread } = useInboxUnread();

  function isSegmentActive(segment: string) {
    return pathname === `${base}/${segment}` || Boolean(pathname?.startsWith(`${base}/${segment}/`));
  }

  function isActive(segment: string) {
    if (segment === "more") {
      return isSegmentActive("more") || MORE_CHILD_SEGMENTS.some(isSegmentActive);
    }
    return isSegmentActive(segment);
  }

  const [today, calendar, inbox, more] = items;

  return (
    <>
      <nav className={styles.nav} aria-label={nav.mainMenu}>
        <NavLink base={base} item={today} active={isActive(today.segment)} label={nav[today.key]} />
        <NavLink
          base={base}
          item={calendar}
          active={isActive(calendar.segment)}
          label={nav[calendar.key]}
        />

        <button
          type="button"
          className={styles.createButton}
          onClick={() => setCreateOpen(true)}
          aria-label={nav.create}
        >
          <span className={styles.createButtonMark}>
            <Icon name="plus" size={22} strokeWidth={1.8} />
          </span>
        </button>

        <NavLink base={base} item={inbox} active={isActive(inbox.segment)} label={nav[inbox.key]} badge={unread} badgeLabel={nav.unreadCount} />
        <NavLink base={base} item={more} active={isActive(more.segment)} label={nav[more.key]} />
      </nav>

      <QuickCreateSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        workspaceSlug={workspaceSlug}
        messages={quickCreate}
      />
    </>
  );
}

function NavLink({
  base,
  item,
  active,
  label,
  badge = 0,
  badgeLabel = "",
}: {
  base: string;
  item: NavEntry;
  active: boolean;
  label: string;
  badge?: number;
  badgeLabel?: string;
}) {
  return (
    <Link
      href={`${base}/${item.segment}`}
      className={`${styles.item} ${active ? styles.itemActive : ""}`}
      aria-current={active ? "page" : undefined}
    >
      <span className={styles.itemIcon}>
        <Icon name={item.icon} size={22} />
        {badge > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unreadLabel(badge)}
          </span>
        )}
      </span>
      <span className={styles.itemLabel}>{label}</span>
      {badge > 0 && <span className="visually-hidden">, {badgeLabel.replace("{count}", String(badge))}</span>}
    </Link>
  );
}
