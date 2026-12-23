"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { getInboxUnreadCountAction } from "@/server/actions/inbox.actions";

interface InboxUnread {
  count: number;
  setCount: (count: number) => void;
}

const Context = createContext<InboxUnread>({ count: 0, setCount: () => {} });

const REFRESH_AFTER_MS = 60_000;

/**
 * Unread number on "Inbox" in both menus. Starts with the server's number, is updated by the Inbox
 * itself, and is refreshed when the owner comes back to the tab (at most once a minute).
 */
export function InboxUnreadProvider({ workspaceSlug, initial, children }: { workspaceSlug: string; initial: number; children: ReactNode }) {
  const [count, setCount] = useState(initial);

  useEffect(() => {
    if (isDemoWorkspaceSlug(workspaceSlug)) return;
    let last = Date.now();
    let stopped = false;
    async function refresh() {
      if (document.visibilityState !== "visible" || Date.now() - last < REFRESH_AFTER_MS) return;
      last = Date.now();
      try {
        const result = await getInboxUnreadCountAction(workspaceSlug);
        if (!stopped && result.ok) setCount(result.data);
      } catch {
        // offline: keep the last number
      }
    }
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [workspaceSlug]);

  const value = useMemo(() => ({ count, setCount }), [count]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useInboxUnread(): InboxUnread {
  return useContext(Context);
}

/** "99+" keeps the badge small. */
export const unreadLabel = (count: number) => (count > 99 ? "99+" : String(count));
