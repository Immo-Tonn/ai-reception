"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../Icon/Icon";
import { closeLabelFor } from "@/lib/i18n/uiLabels";
import { tabTarget } from "./focusTrap";
import styles from "./Sheet.module.css";
import { useIsClient } from "@/lib/hooks/useClientValue";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open sheets, bottom to top: only the top one reacts to Tab and Escape. */
const openSheets: HTMLElement[] = [];

/**
 * Mobile-first bottom sheet: full-width sheet sliding from the bottom on
 * phones, centered modal on tablet/desktop (§84 — appointment drawer/modal
 * builds on this same primitive later).
 *
 * Rendered through a portal straight into `document.body` instead of
 * inline where the component is used. `position: fixed` is only ever
 * fixed to the viewport if no ancestor establishes its own containing
 * block (a `transform`, `filter`, `contain`, etc. anywhere between this
 * component and `<body>`) — a portal makes that guarantee unconditional,
 * so the sheet can never end up laid out inside a page's scroll/flow
 * (e.g. rendering "inside" the Calendar list instead of floating above
 * it) no matter what a future ancestor component does.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const mounted = useIsClient();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Focus goes to the dialog itself, not to its first field: that would open the keyboard on
  // phones. A field that already took focus (autofocus) keeps it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !mounted || !dialog) return;
    const previous = document.activeElement;
    openSheets.push(dialog);
    if (!dialog.contains(previous)) dialog.focus({ preventScroll: true });

    function handleTab(event: KeyboardEvent) {
      if (event.key !== "Tab" || !dialog || openSheets.at(-1) !== dialog) return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.getClientRects().length > 0);
      const active = document.activeElement;
      const target = tabTarget(items.indexOf(active as HTMLElement), items.length, event.shiftKey, active !== dialog && dialog.contains(active));
      if (target === null) return;
      event.preventDefault();
      (items[target] ?? dialog).focus();
    }
    document.addEventListener("keydown", handleTab);

    return () => {
      document.removeEventListener("keydown", handleTab);
      openSheets.splice(openSheets.indexOf(dialog), 1);
      const active = document.activeElement;
      // Never take focus from something that received it in the meantime.
      const focusIsFree = !active || active === document.body || dialog.contains(active);
      if (focusIsFree && previous instanceof HTMLElement && previous.isConnected && !dialog.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && openSheets.at(-1) === dialogRef.current) onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      className={styles.overlay}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} tabIndex={-1} className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles.grabber} />
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>{title}</h2>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label={closeLabelFor(document.documentElement.lang)}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
