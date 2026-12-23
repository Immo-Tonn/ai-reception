"use client";

import Link from "next/link";
import type { KeyboardEvent } from "react";
import { Icon } from "@/components/ui";
import type { AppointmentStatus } from "@/features/appointments/types";
import { useAppointments } from "@/features/appointments/useAppointments";
import { useInvoices } from "@/features/finance/useInvoices";
import { useFeatureEnabled } from "@/features/workspace/FeatureFlags";
import { calculateOutstanding } from "@/features/finance/calculations";
import { isOpenInvoice } from "@/features/finance/status";
import { isDemoWorkspaceSlug } from "@/features/workspace/registry";
import { useWorkspaceConfig, useWorkspaceTimeZone, useWorkspaceToday } from "@/features/workspace/WorkspaceCatalog";
import { resolveServiceLabel } from "@/features/services/label";
import { useClientValue } from "@/lib/hooks/useClientValue";
import { nowAsWallClock } from "@/lib/time/zonedTime";
import type { Locale, Messages } from "@/lib/i18n";
import { formatCurrency, formatDate, formatMinutes } from "@/lib/i18n/format";
import styles from "./page.module.css";

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Every attention/schedule row is a real link — <Link> gives native Enter
 * handling, click-to-open-in-new-tab, and crawlable hrefs "for free";
 * browsers just don't fire it on Space the way they do for <button>, so
 * this one handler (shared by every row below) adds that back. */
function activateOnSpace(event: KeyboardEvent<HTMLAnchorElement>) {
  if (event.key === " ") {
    event.preventDefault();
    event.currentTarget.click();
  }
}

/** Yellow = still waits for the business; grey = nothing to do any more. */
const STATUS_BADGE: Partial<Record<AppointmentStatus, string>> = {
  confirmed: styles.badgeConfirmed,
  checkedIn: styles.badgeConfirmed,
  inProgress: styles.badgeConfirmed,
  completed: styles.badgeConfirmed,
  noShow: styles.badgePrivate,
};

interface AttentionItem {
  id: string;
  text: string;
  /** Where tapping/clicking the row takes you — resolved once up front
   * (see `attentionItems` below) so new attention-item types only need
   * to add a case there, never touch the render/interaction code. */
  href: string;
}

export function TodayView({
  workspaceSlug,
  locale,
  dashboard,
  statusMessages,
}: {
  workspaceSlug: string;
  locale: Locale;
  dashboard: Messages["dashboard"];
  statusMessages: Messages["appointmentStatus"];
}) {
  const { items: appointments } = useAppointments(workspaceSlug);
  const financeOn = useFeatureEnabled("finance");
  const aiOn = useFeatureEnabled("ai") || isDemoWorkspaceSlug(workspaceSlug);
  const { items: invoices } = useInvoices(workspaceSlug, financeOn);
  const workspaceServices = useWorkspaceConfig(workspaceSlug).services;

  const todayIso = useWorkspaceToday(workspaceSlug);
  const timeZone = useWorkspaceTimeZone(workspaceSlug);
  // Business wall clock; demo workspaces have no zone and use the visitor's own clock.
  const hour = useClientValue(
    () => (timeZone ? nowAsWallClock(new Date(), timeZone) : new Date()).getHours(),
    timeZone ? nowAsWallClock(new Date(), timeZone).getHours() : 12,
  );
  const greeting =
    hour >= 5 && hour < 12 ? dashboard.greeting : hour >= 12 && hour < 18 ? dashboard.greetingAfternoon : dashboard.greetingEvening;

  const todayAppointments = appointments
    .filter((a) => a.date === todayIso && a.status !== "cancelled")
    .sort((a, b) => a.time.localeCompare(b.time));

  const revenueToday = todayAppointments
    .filter((a) => a.paid)
    .reduce((sum, a) => sum + a.price, 0);
  // Every request still waiting for an answer, not only today's; the nearest one first.
  const pending = appointments
    .filter((a) => a.status === "pending" && a.date >= todayIso)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const outstanding = calculateOutstanding(invoices);
  const firstUnpaidInvoice = invoices.find((i) => isOpenInvoice(i.status));

  const attentionItems: AttentionItem[] = [];
  if (pending.length > 0) {
    // Opens the nearest request with its Confirm / Cancel actions; once answered, the next one is here.
    attentionItems.push({
      id: "confirm",
      text: dashboard.attentionConfirm.replace("{count}", String(pending.length)),
      href: `/${workspaceSlug}/calendar?appointment=${pending[0].id}&date=${pending[0].date}`,
    });
  }
  if (financeOn && firstUnpaidInvoice) {
    // No dedicated Invoice Detail route exists yet — Finance is the
    // closest existing screen, opened with the invoice pre-selected so
    // it's highlighted and scrolled into view instead of making the
    // user find it again in the list.
    attentionItems.push({
      id: "invoice",
      text: dashboard.attentionInvoice.replace("{number}", firstUnpaidInvoice.number),
      href: `/${workspaceSlug}/finance?invoice=${firstUnpaidInvoice.number.replace(/^#/, "")}`,
    });
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>{formatDate(new Date(`${todayIso}T12:00:00`), locale, { dateStyle: "full" })}</p>
        <h1 className={styles.greeting}>{greeting}</h1>
        <p className={styles.subtitle}>{dashboard.subtitle}</p>
      </header>

      <section className={`${styles.metrics} ${financeOn ? styles.metricsFour : styles.metricsTwo}`}>
        <div className={`${styles.metricCard} ${styles.metricBlue}`}>
          <span className={styles.metricLabel}>{dashboard.cardToday}</span>
          <span className={styles.metricValue}>{todayAppointments.length}</span>
          <span className={styles.metricMeta}>{dashboard.cardBookings}</span>
        </div>
        {financeOn ? (
          <div className={`${styles.metricCard} ${styles.metricMint} ${styles.metricWide}`}>
            <span className={styles.metricLabel}>{dashboard.cardRevenue}</span>
            <span className={styles.metricValue}>{formatCurrency(revenueToday, "EUR", locale)}</span>
          </div>
        ) : null}
        <div className={`${styles.metricCard} ${styles.metricPeach}`}>
          <span className={styles.metricLabel}>{dashboard.cardRequests}</span>
          <span className={styles.metricValue}>{pending.length}</span>
          <span className={styles.metricMeta}>{dashboard.cardRequestsNew}</span>
        </div>
        {financeOn ? (
          <div className={`${styles.metricCard} ${styles.metricLavender}`}>
            <span className={styles.metricLabel}>{dashboard.cardOutstanding}</span>
            <span className={styles.metricValue}>{formatCurrency(outstanding, "EUR", locale)}</span>
          </div>
        ) : null}
      </section>

      {attentionItems.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{dashboard.needsAttention}</h2>
          <div className={styles.attentionList}>
            {attentionItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className={styles.attentionItem}
                onKeyDown={activateOnSpace}
              >
                <span className={styles.attentionLeft}>
                  <span className={styles.attentionDot} />
                  <span className={styles.attentionText}>{item.text}</span>
                </span>
                <span className={styles.attentionAction} aria-hidden="true">
                  <Icon name="chevronRight" size={16} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{dashboard.schedule}</h2>
        {todayAppointments.length === 0 ? (
          <div className={styles.attentionItem}>
            <span className={styles.attentionText}>{dashboard.noScheduleToday}</span>
          </div>
        ) : (
          <div className={styles.scheduleList}>
            {todayAppointments.map((item) => {
              const isPrivate = item.visibility === "private";
              return (
                <Link
                  key={item.id}
                  href={isPrivate ? `/${workspaceSlug}/calendar?date=${item.date}` : `/${workspaceSlug}/calendar?appointment=${item.id}&date=${item.date}`}
                  className={styles.scheduleRow}
                  onKeyDown={activateOnSpace}
                >
                  <span className={styles.scheduleTime}>{item.time}</span>
                  <span
                    className={`${styles.scheduleAvatar} ${isPrivate ? styles.scheduleAvatarPrivate : ""}`}
                  >
                    {isPrivate ? "•" : initials(item.client)}
                  </span>
                  <div className={styles.scheduleBody}>
                    <p className={styles.scheduleTitle}>
                      {isPrivate ? dashboard.statusBusy : item.client}
                    </p>
                    {!isPrivate && (
                      <p className={styles.scheduleSubtitle}>
                        {resolveServiceLabel(item.service, workspaceServices, locale)}
                      </p>
                    )}
                  </div>
                  <div className={styles.scheduleMeta}>
                    <span className={styles.scheduleDuration}>{formatMinutes(item.durationMinutes, locale)}</span>
                    {isPrivate ? (
                      <span className={`${styles.badge} ${styles.badgePrivate}`}>
                        <Icon name="lock" size={11} />
                        {dashboard.private}
                      </span>
                    ) : (
                      <span
                        className={`${styles.badge} ${STATUS_BADGE[item.status] ?? styles.badgePending}`}
                      >
                        {statusMessages[item.status]}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Secondary: the day's schedule comes first. */}
      {aiOn && (
      <Link
        href={`/${workspaceSlug}/assistant`}
        className={styles.assistantEntry}
        onKeyDown={activateOnSpace}
      >
        <span className={styles.assistantEntryIcon}>
          <Icon name="assistant" size={18} />
        </span>
        <span className={styles.assistantEntryBody}>
          <span className={styles.assistantEntryTitle}>{dashboard.askAssistant}</span>
          <span className={styles.assistantEntryHint}>{dashboard.askAssistantHint}</span>
        </span>
        <Icon name="chevronRight" size={18} />
      </Link>
      )}
    </main>
  );
}
