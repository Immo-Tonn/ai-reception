"use client";

import { getStaffLabel } from "@/features/staff/label";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { useMemo, useState } from "react";
import { useAppointments } from "@/features/appointments/useAppointments";
import { useInvoices } from "@/features/finance/useInvoices";
import { useFeatureEnabled } from "@/features/workspace/FeatureFlags";
import { useLeads } from "@/features/work/useWork";
import { computeAnalytics, type AnalyticsPeriod } from "@/features/analytics/calculations";
import type { FinancialBucket } from "@/features/appointments/types";
import { getWorkspaceConfig } from "@/features/workspace/registry";
import { useWorkspaceToday } from "@/features/workspace/WorkspaceCatalog";
import type { Locale, Messages } from "@/lib/i18n";
import { formatCurrency, formatMinutes } from "@/lib/i18n/format";
import styles from "./page.module.css";

export function AnalyticsView({
  workspaceSlug,
  locale,
  messages,
}: {
  workspaceSlug: string;
  locale: Locale;
  messages: Messages["analytics"];
}) {
  const { messages: { common } } = useI18n();
  const { items: appointments } = useAppointments(workspaceSlug);
  const financeOn = useFeatureEnabled("finance");
  const { items: invoices } = useInvoices(workspaceSlug, financeOn);
  const today = useWorkspaceToday(workspaceSlug);
  const { items: leads } = useLeads(workspaceSlug);
  const workspace = useMemo(() => getWorkspaceConfig(workspaceSlug), [workspaceSlug]);
  const demoServices = workspace.services;
  const pageIntro = workspace.analyticsIntro?.[locale];

  const [periodDays, setPeriodDays] = useState<AnalyticsPeriod>(30);
  const [service, setService] = useState<string>("all");
  const [staff, setStaff] = useState<string>("all");
  const [bucket, setBucket] = useState<FinancialBucket | "all">("all");

  const staffOptions = useMemo(
    () => Array.from(new Set(appointments.map((a) => a.staff))),
    [appointments],
  );

  const result = useMemo(
    () =>
      computeAnalytics({
        today,
        appointments,
        invoices,
        leads,
        filters: { periodDays, service, staff, bucket },
      }),
    [today, appointments, invoices, leads, periodDays, service, staff, bucket],
  );


  const maxServiceCount = result.popularServices[0]?.count ?? 0;
  const maxUtilizationMinutes = result.staffUtilization[0]?.minutes ?? 0;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{messages.title}</h1>
      </header>

      {pageIntro && <p className={styles.pageIntro}>{pageIntro}</p>}

      <div className={styles.filters}>
        <select suppressHydrationWarning
          className={styles.select}
          aria-label={messages.periodLabel}
          value={periodDays}
          onChange={(event) => setPeriodDays(Number(event.target.value) as AnalyticsPeriod)}
        >
          <option value={7}>{messages.period7}</option>
          <option value={30}>{messages.period30}</option>
          <option value={90}>{messages.period90}</option>
        </select>

        {financeOn ? (
          <select suppressHydrationWarning className={styles.select} aria-label={messages.bucketFilterLabel} value={bucket} onChange={(event) => setBucket(event.target.value as FinancialBucket | "all")}>
            <option value="all">{messages.bucketAll}</option>
            <option value="main">{messages.bucketMain}</option>
            <option value="private">{messages.bucketPrivate}</option>
          </select>
        ) : null}

        <select suppressHydrationWarning className={styles.select} aria-label={messages.serviceFilterLabel} value={service} onChange={(event) => setService(event.target.value)}>
          <option value="all">{messages.filterAllOption}</option>
          {demoServices.map((item) => (
            <option key={item.id} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>

        <select suppressHydrationWarning className={styles.select} aria-label={messages.staffFilterLabel} value={staff} onChange={(event) => setStaff(event.target.value)}>
          <option value="all">{messages.filterAllOption}</option>
          {staffOptions.map((name) => (
            <option key={name} value={name}>
              {getStaffLabel(name, common.you)}
            </option>
          ))}
        </select>
      </div>

      {financeOn ? (
        <div className={styles.revenueCard}>
          <div className={styles.revenueLabel}>{messages.revenueTitle}</div>
          <div className={styles.revenueValue}>
            {formatCurrency(result.revenue.combined, result.revenue.currency, locale)}
          </div>
          <div className={styles.revenueBreakdown}>
            <span>
              <span className={styles.revenueDotMain} />
              {messages.bucketMain}: {formatCurrency(result.revenue.main, result.revenue.currency, locale)}
            </span>
            <span>
              <span className={styles.revenueDotPrivate} />
              {messages.bucketPrivate}: {formatCurrency(result.revenue.private, result.revenue.currency, locale)}
            </span>
          </div>
        </div>
      ) : null}

      <div className={styles.summaryRow}>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.appointmentsTitle}</span>
          <span className={styles.summaryValue}>{result.appointmentsTotal}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.completedLabel}</span>
          <span className={styles.summaryValue}>{result.completed}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.cancelledLabel}</span>
          <span className={styles.summaryValue}>{result.cancelled}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.noShowLabel}</span>
          <span className={styles.summaryValue}>{result.noShow}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.newClientsLabel}</span>
          <span className={styles.summaryValue}>{result.newClients}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.returningClientsLabel}</span>
          <span className={styles.summaryValue}>{result.returningClients}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.averageTicketLabel}</span>
          <span className={styles.summaryValue}>
            {formatCurrency(result.averageTicket, result.revenue.currency, locale)}
          </span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>{messages.outstandingInvoicesTitle}</span>
          <span className={styles.summaryValue}>
            {formatCurrency(result.outstanding, result.revenue.currency, locale)}
          </span>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>{messages.popularServicesTitle}</h2>
        {result.popularServices.length === 0 ? (
          <div className={styles.noData}>{messages.noData}</div>
        ) : (
          <div className={styles.barList}>
            {result.popularServices.map((item) => (
              <div key={item.service} className={styles.barRow}>
                <div className={styles.barLabelRow}>
                  <span>{item.service}</span>
                  <span>{item.count}</span>
                </div>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{ width: `${maxServiceCount ? (item.count / maxServiceCount) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>{messages.staffUtilizationTitle}</h2>
        {result.staffUtilization.length === 0 ? (
          <div className={styles.noData}>{messages.noData}</div>
        ) : (
          <div className={styles.barList}>
            {result.staffUtilization.map((item) => (
              <div key={item.staff} className={styles.barRow}>
                <div className={styles.barLabelRow}>
                  <span>{getStaffLabel(item.staff, common.you)}</span>
                  <span>{formatMinutes(item.minutes, locale)}</span>
                </div>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{
                      width: `${maxUtilizationMinutes ? (item.minutes / maxUtilizationMinutes) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>{messages.leadConversionTitle}</h2>
        <div className={styles.card}>
          {result.leadConversion.total === 0
            ? messages.noData
            : messages.leadConversionValue
                .replace("{won}", String(result.leadConversion.won))
                .replace("{total}", String(result.leadConversion.total))}
        </div>
      </div>
    </main>
  );
}
