"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { localIsoDate } from "@/lib/date/localIsoDate";
import { describeSaveError } from "@/lib/repository/describeSaveError";
import { restoreClientAction } from "@/server/actions/clientArchive.actions";
import { CANCELLED_LIKE, HISTORY_STATUSES, type DeleteBlocker } from "@/features/appointments/statusRules";
import { getAppointmentDeleteBlockersAction } from "@/server/actions/appointments.actions";
import { Button, Icon } from "@/components/ui";
import { AppointmentSheet, type AppointmentSaveResult } from "@/components/calendar/AppointmentSheet";
import { QuickActionsSheet } from "@/components/calendar/QuickActionsSheet";
import { MoveAppointmentSheet } from "@/components/calendar/MoveAppointmentSheet";
import { HistorySheet } from "@/components/calendar/HistorySheet";
import { StatusBadge } from "@/components/calendar/StatusBadge";
import { TimeGrid, type TimeGridColumn } from "@/components/calendar/TimeGrid";
import { MonthGrid } from "@/components/calendar/MonthGrid";
import { formatMinutes } from "@/lib/i18n/format";
import { useAppointments } from "@/features/appointments/useAppointments";
import { useAuditLog } from "@/features/auditLog/useAuditLog";
import { useWaitingList } from "@/features/waitingList/useWaitingList";
import { matchWaitingList } from "@/features/waitingList/matching";
import { saveSeries } from "@/features/appointments/series";
import type { Appointment, AppointmentStatus } from "@/features/appointments/types";
import { useWorkspaceConfig, useWorkspaceTimeZone, useWorkspaceToday, useWorkspaceWorkingHours } from "@/features/workspace/WorkspaceCatalog";
import { useClients } from "@/features/clients/useClients";
import { resolveServiceLabel } from "@/features/services/label";
import { getStaffLabel } from "@/features/staff/label";
import type { Locale, Messages } from "@/lib/i18n";
import { formatDateList } from "@/lib/i18n/format";
import styles from "./page.module.css";

// "Show cancelled" is remembered per browser; read through useSyncExternalStore (server render = hidden).
const SHOW_CANCELLED_KEY = "serviceos:calendar:showCancelled";
const SHOW_CANCELLED_EVENT = "serviceos:showCancelled";
function readShowCancelled(): boolean {
  try {
    return window.localStorage.getItem(SHOW_CANCELLED_KEY) === "1";
  } catch {
    return false; // storage unavailable: default stays "hidden"
  }
}
function subscribeShowCancelled(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SHOW_CANCELLED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SHOW_CANCELLED_EVENT, onChange);
  };
}

type DesktopView = "day" | "week" | "month" | "staff" | "list";

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function startOfWeek(date: string) {
  const d = new Date(date + "T00:00:00");
  const offset = (d.getDay() + 6) % 7; // Monday-first
  d.setDate(d.getDate() - offset);
  return d;
}

// Anchored to the Monday of the selected date's week — not centered on
// the selected date itself — so tapping another day in the SAME week
// only toggles which chip is active instead of shifting/remounting the
// whole strip (that recenter-every-tap was the "flash" on day switch).
function buildWeekStrip(centerDate: string) {
  const start = startOfWeek(centerDate);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return localIsoDate(day);
  });
}

export function CalendarView({
  workspaceSlug,
  locale,
  common,
  calendar,
  appointment,
  dashboard,
  appointmentStatus,
  quickActions,
  move,
  recurrence,
  conflict,
  auditLog,
  repositoryErrors,
  canCorrect,
}: {
  workspaceSlug: string;
  locale: Locale;
  common: Messages["common"];
  calendar: Messages["calendar"];
  appointment: Messages["appointment"];
  dashboard: Messages["dashboard"];
  appointmentStatus: Messages["appointmentStatus"];
  quickActions: Messages["quickActions"];
  move: Messages["move"];
  recurrence: Messages["recurrence"];
  auditLog: Messages["auditLog"];
  conflict: Messages["conflict"];
  repositoryErrors: Messages["repositoryErrors"];
  /** owner / admin / manager: may correct a recorded outcome (server-checked as well). */
  canCorrect: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // The one Calendar/Appointment engine, configured per industry — see
  // src/features/workspace. Swapping `/demo-salon` for `/demo-werkstatt`
  // changes only this lookup's result, never the components below it.
  const workspace = useWorkspaceConfig(workspaceSlug);
  const workingHours = useWorkspaceWorkingHours(workspaceSlug);
  const demoServices = workspace.services;
  const demoStaff = workspace.staff;
  const demoResources = workspace.resources;
  const youLabel = common.you;
  const staffLabelOverride = workspace.staffLabel?.[locale];
  const resourceLabelOverride = workspace.resourceLabel?.[locale];
  const noResourceLabelOverride = workspace.noResourceLabel?.[locale];

  const { items: appointments, create, update, remove, refresh: refreshAppointments } = useAppointments(workspaceSlug);
  const { log, entries: auditEntries } = useAuditLog(workspaceSlug);
  const { items: waitingListEntries } = useWaitingList(workspaceSlug);
  const { items: clients, create: createClient, refresh: refreshClients } = useClients(workspaceSlug);

  // Real workspace: opens on the workspace-local today (same as Today).
  // Demo workspaces keep their seeded demo day.
  const workspaceToday = useWorkspaceToday(workspaceSlug);
  const workspaceTimeZone = useWorkspaceTimeZone(workspaceSlug);
  const isRealWorkspace = workspaceTimeZone !== null;
  const [selectedDate, setSelectedDate] = useState(
    searchParams.get("date") ?? (isRealWorkspace ? workspaceToday : "2026-09-22"),
  );
  const [staffFilter, setStaffFilter] = useState<string>("all");
  // Cancelled appointments no longer occupy time: hidden unless asked for (remembered per browser).
  const storedShowCancelled = useSyncExternalStore(subscribeShowCancelled, readShowCancelled, () => false);
  // Session fallback when storage is unavailable (private mode): the toggle still works on this page.
  const [showCancelledOverride, setShowCancelledOverride] = useState<boolean | null>(null);
  const showCancelled = showCancelledOverride ?? storedShowCancelled;
  function toggleShowCancelled() {
    const next = !showCancelled;
    setShowCancelledOverride(next);
    try {
      window.localStorage.setItem(SHOW_CANCELLED_KEY, next ? "1" : "0");
      window.dispatchEvent(new Event(SHOW_CANCELLED_EVENT));
    } catch {
      // ignore: the override above keeps the choice for this visit
    }
  }
  // What the calendar SHOWS (the full list still drives conflict checks and deep links).
  const shownAppointments = useMemo(
    () => (showCancelled ? appointments : appointments.filter((a) => !CANCELLED_LIKE.has(a.status))),
    [appointments, showCancelled],
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<{ kind: "success" | "warning"; text: string } | null>(null);
  // Server answer for ONE appointment id (a stale answer for another id is never shown).
  const [fetchedBlockers, setFetchedBlockers] = useState<{ id: string; list: DeleteBlocker[] } | null>(null);
  const [desktopView, setDesktopView] = useState<DesktopView>("day");
  const [listScope, setListScope] = useState<"upcoming" | "past">("upcoming");
  // Week on phones: bring the selected day into view (Monday-first columns, 56px time axis).
  const mobileWeekScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (desktopView !== "week") return;
    const box = mobileWeekScrollRef.current;
    if (!box || box.scrollWidth <= box.clientWidth) return;
    const index = (new Date(selectedDate + "T00:00:00").getDay() + 6) % 7;
    const columnWidth = (box.scrollWidth - 56) / 7;
    box.scrollLeft = Math.max(0, index * columnWidth - columnWidth / 2);
  }, [desktopView, selectedDate]);

  const [editing, setEditing] = useState<Appointment | null>(null);
  // Can the appointment being edited be physically deleted? Real workspaces ask the server
  // (role, history, online booking, invoice, waiting list); demo workspaces apply the status rule.
  const editingId = editing?.id ?? null;
  useEffect(() => {
    if (!editingId || !isRealWorkspace) return;
    let alive = true;
    getAppointmentDeleteBlockersAction(workspaceSlug, editingId).then((r) => {
      if (alive) setFetchedBlockers({ id: editingId, list: r.ok ? r.data : ["not_permitted"] });
    });
    return () => {
      alive = false;
    };
  }, [editingId, isRealWorkspace, workspaceSlug]);
  const deleteBlockers: DeleteBlocker[] | null = !editing
    ? null
    : !isRealWorkspace
      ? HISTORY_STATUSES.has(editing.status) ? ["has_history"] : []
      : fetchedBlockers?.id === editing.id ? fetchedBlockers.list : null;
  const createParam = searchParams.get("create");
  const [sheetOpen, setSheetOpen] = useState(createParam === "appointment");
  const prefillClient = searchParams.get("client") ?? "";
  // "Create → Appointment" while already on Calendar only changes the query
  // string (no remount), so open the sheet when `?create=` appears.
  const [seenCreateParam, setSeenCreateParam] = useState(createParam);
  if (createParam !== seenCreateParam) {
    setSeenCreateParam(createParam);
    if (createParam === "appointment") {
      setEditing(null);
      setSheetOpen(true);
    }
  }

  // Store only the id and derive the live object from `appointments` on
  // every render — holding the Appointment object itself would freeze a
  // stale snapshot in the sheet after a status change, move, etc. A
  // `?appointment=<id>` deep link (e.g. Today's "needs attention" items)
  // opens straight on that appointment's Quick Actions instead of the
  // day list, so client/service/date/time/status and Confirm/Open
  // client are visible immediately.
  const [quickActionsTargetId, setQuickActionsTargetId] = useState<string | null>(
    searchParams.get("appointment"),
  );
  const [moveTargetId, setMoveTargetId] = useState<string | null>(null);
  const [lastCancelMatchCount, setLastCancelMatchCount] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Brief highlight + confirmation on the row for an appointment just
  // created via Save — otherwise a save onto a date outside the current
  // view (e.g. next week) looks like nothing happened at all.
  const [justSavedId, setJustSavedId] = useState<string | null>(null);
  const [savedFeedbackVisible, setSavedFeedbackVisible] = useState(false);

  const quickActionsTarget = appointments.find((a) => a.id === quickActionsTargetId) ?? null;
  const moveTarget = appointments.find((a) => a.id === moveTargetId) ?? null;

  const weekStrip = useMemo(() => buildWeekStrip(selectedDate), [selectedDate]);
  const staffList = useMemo(
    () => Array.from(new Set(appointments.map((item) => item.staff))),
    [appointments],
  );

  const hiddenCancelledToday = showCancelled
    ? 0
    : appointments.filter((a) => a.date === selectedDate && CANCELLED_LIKE.has(a.status) && (staffFilter === "all" || a.staff === staffFilter)).length;

  const dayAppointments = shownAppointments
    .filter((item) => item.date === selectedDate)
    .filter((item) => staffFilter === "all" || item.staff === staffFilter)
    .sort((a, b) => a.time.localeCompare(b.time));

  // "List" view: every appointment, grouped by day. Upcoming = the workspace's
  // today and later, soonest first; Past = earlier, most recent first. "Today"
  // is the workspace-local day (never the browser clock); demos keep their seeded day.
  const listToday = isRealWorkspace ? workspaceToday : "2026-09-22";
  const listGroups = useMemo(() => {
    const filtered = appointments
      .filter((item) => (listScope === "upcoming" ? item.date >= listToday : item.date < listToday))
      .filter((item) => staffFilter === "all" || item.staff === staffFilter)
      .sort((a, b) =>
        listScope === "upcoming"
          ? `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
          : `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`),
      );
    const groups: { date: string; items: Appointment[] }[] = [];
    for (const item of filtered) {
      const last = groups[groups.length - 1];
      if (last && last.date === item.date) last.items.push(item);
      else groups.push({ date: item.date, items: [item] });
    }
    return groups;
  }, [appointments, listScope, listToday, staffFilter]);

  function openCreate() {
    setEditing(null);
    setSheetOpen(true);
  }

  function openEdit(item: Appointment) {
    setEditing(item);
    setSheetOpen(true);
    setQuickActionsTargetId(null);
  }

  function closeSheet() {
    setSheetOpen(false);
    if (searchParams.get("create")) {
      router.replace(`/${workspaceSlug}/calendar`);
    }
  }

  async function handleSave(result: AppointmentSaveResult) {
    setActionError(null);
    if (result.mode === "create") {
      await saveSeries(result.appointments, async (appt) => {
        await create(appt);
        log({
          action: "created",
          entityType: "appointment",
          entityId: appt.id,
          summary: `${appt.client} · ${appt.service} · ${appt.date} ${appt.time}`,
          source: "user",
        });
      });
      if (result.skippedDates?.length) {
        setActionError(appointment.seriesSkipped.replace("{dates}", formatDateList(result.skippedDates, locale)));
      }
      // Land on the new appointment: jump the day view to its date (it
      // may be outside the current week/month view, or the view may
      // have been on Week/Month/Staff), clear any staff filter that
      // would hide it, and briefly highlight the row so a save that
      // lands elsewhere in time doesn't look like it silently failed.
      const first = result.appointments[0];
      if (first) {
        setSelectedDate(first.date);
        setDesktopView("day");
        setStaffFilter("all");
        setJustSavedId(first.id);
        setSavedFeedbackVisible(true);
        setTimeout(() => setJustSavedId(null), 3000);
        setTimeout(() => setSavedFeedbackVisible(false), 2500);
      }
      return;
    }

    if (result.mode === "updateOne") {
      const before = appointments.find((a) => a.id === result.id);
      await update(result.id, result.patch);
      const statusChanged =
        before && result.patch.status && result.patch.status !== before.status;
      const summary = statusChanged
        ? auditLog.statusChanged.replace(
            "{status}",
            appointmentStatus[result.patch.status as AppointmentStatus],
          )
        : `${auditLog.updated}: ${result.patch.client ?? before?.client ?? ""}`;
      log({
        action: statusChanged ? "statusChanged" : "updated",
        entityType: "appointment",
        entityId: result.id,
        summary,
        source: "user",
      });
      return;
    }

    if (result.mode === "updateSeries") {
      const targets = appointments.filter(
        (a) => a.seriesId === result.seriesId && a.date >= result.fromDate,
      );
      await saveSeries(targets, (target) => update(target.id, result.patch));
      log({
        action: "updated",
        entityType: "appointment",
        entityId: result.seriesId,
        summary: `${targets.length} appointments in series updated`,
        source: "user",
      });
    }
  }

  async function handleDelete() {
    if (!editing) return;
    setActionError(null);
    try {
      await remove(editing.id);
    } catch (error) {
      setActionError(describeSaveError(error, repositoryErrors));
      setSheetOpen(false);
      return;
    }
    log({
      action: "deleted",
      entityType: "appointment",
      entityId: editing.id,
      summary: `${editing.client} · ${editing.service}`,
      source: "user",
    });
    setSheetOpen(false);
  }

  async function handleSetStatus(appt: Appointment, status: AppointmentStatus) {
    setActionError(null);
    try {
      await update(appt.id, { status });
    } catch (error) {
      // The server applies the same status rules; show its reason instead of an unhandled error.
      setActionError(describeSaveError(error, repositoryErrors));
      return;
    }
    log({
      action: status === "cancelled" ? "cancelled" : "statusChanged",
      entityType: "appointment",
      entityId: appt.id,
      summary:
        status === "cancelled"
          ? `${auditLog.cancelled}: ${appt.client}`
          : auditLog.statusChanged.replace("{status}", appointmentStatus[status]),
      source: "user",
    });
  }

  /** Explicit restore (owner / admin). The appointment itself does not change. */
  async function handleRestoreClient(appt: Appointment) {
    if (!appt.clientId || archiveBusy) return;
    setArchiveBusy(true);
    setArchiveNotice(null);
    const result = await restoreClientAction(workspaceSlug, appt.clientId);
    if (result.ok) {
      await Promise.all([refreshAppointments(), refreshClients()]);
      setArchiveNotice({ kind: "success", text: quickActions.clientRestored });
    } else {
      setArchiveNotice({ kind: "warning", text: quickActions.restoreFailed });
    }
    setArchiveBusy(false);
  }

  async function handleConfirmCancel(appt: Appointment) {
    const matches = matchWaitingList(appt, waitingListEntries);
    setLastCancelMatchCount(matches.length);
    await handleSetStatus(appt, "cancelled");
  }

  async function handleTogglePaid(appt: Appointment) {
    setActionError(null);
    try {
      await update(appt.id, { paid: !appt.paid });
    } catch (error) {
      setActionError(describeSaveError(error, repositoryErrors));
      return;
    }
    log({
      action: "updated",
      entityType: "appointment",
      entityId: appt.id,
      summary: `${appt.client}: ${!appt.paid ? quickActions.markPaid : quickActions.markUnpaid}`,
      source: "user",
    });
  }

  function handleOpenClient(appt: Appointment) {
    const client = clients.find((c) => c.name === appt.client);
    router.push(client ? `/${workspaceSlug}/clients/${client.id}` : `/${workspaceSlug}/clients`);
  }

  async function handleMoveConfirm(appt: Appointment, date: string, time: string) {
    const fromTime = appt.time;
    setActionError(null);
    try {
      await update(appt.id, { date, time });
    } catch (error) {
      setActionError(describeSaveError(error, repositoryErrors));
      return;
    }
    log({
      action: "moved",
      entityType: "appointment",
      entityId: appt.id,
      summary: `${appt.client}: ${auditLog.moved.replace("{fromTime}", fromTime).replace("{toTime}", time)} (${date})`,
      source: "user",
    });
  }

  function renderRow(item: Appointment) {
    const isMasked = item.visibility === "private";
    return (
      <button
        key={item.id}
        type="button"
        className={`${styles.row} ${item.id === justSavedId ? styles.rowJustSaved : ""} ${CANCELLED_LIKE.has(item.status) ? styles.rowCancelled : item.status === "noShow" ? styles.rowNoShow : ""}`}
        onClick={() => setQuickActionsTargetId(item.id)}
      >
        <span className={styles.rowTime}>{item.time}</span>
        <span className={`${styles.rowAvatar} ${isMasked ? styles.rowAvatarMasked : ""}`}>
          {isMasked ? "•" : initials(item.client)}
        </span>
        <span className={styles.rowBody}>
          <span className={styles.rowTitle}>
            {isMasked ? dashboard.statusBusy : item.client}
            {!isMasked && item.clientArchived ? ` · ${quickActions.clientArchivedNotice}` : ""}
          </span>
          {!isMasked && (
            <span className={styles.rowSubtitle}>
              {resolveServiceLabel(item.service, demoServices, locale)}
            </span>
          )}
        </span>
        <span className={styles.rowMeta}>
          <span className={styles.rowDuration}>{formatMinutes(item.durationMinutes, locale)}</span>
          {isMasked ? (
            <span className={styles.rowDuration}>
              <Icon name="lock" size={11} /> {dashboard.private}
            </span>
          ) : (
            <StatusBadge status={item.status} labels={appointmentStatus} variant="onLight" />
          )}
        </span>
      </button>
    );
  }

  // ---- Desktop: Week view columns ----
  const weekDays = useMemo(() => {
    const start = startOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return localIsoDate(d);
    });
  }, [selectedDate]);

  const weekColumns: TimeGridColumn[] = weekDays.map((iso) => {
    const d = new Date(iso + "T00:00:00");
    return {
      key: iso,
      // Weekday via the static lookup, not Intl — see the note by
      // `weekdaysShort` in the i18n data files for why.
      label: `${calendar.weekdaysShort[d.getDay()]} ${d.getDate()}`,
      appointments: shownAppointments
        .filter((a) => a.date === iso)
        .filter((a) => staffFilter === "all" || a.staff === staffFilter),
    };
  });

  // ---- Desktop: Staff view columns (single day, one column per staff) ----
  const staffColumns: TimeGridColumn[] = demoStaff.map((s) => ({
    key: s.id,
    label: getStaffLabel(s.name, youLabel),
    appointments: shownAppointments.filter((a) => a.date === selectedDate && a.staff === s.name),
  }));

  /** Prev/next by the period of the current view: day (day/staff), week, or a whole MONTH. */
  function shiftPeriod(direction: 1 | -1) {
    const d = new Date(selectedDate + "T00:00:00");
    if (desktopView === "month") d.setMonth(d.getMonth() + direction, 1);
    else d.setDate(d.getDate() + (desktopView === "week" ? 7 : 1) * direction);
    setSelectedDate(localIsoDate(d));
  }

  function periodLabel() {
    const d = new Date(selectedDate + "T00:00:00");
    const thisYear = selectedDate.slice(0, 4) === workspaceToday.slice(0, 4);
    // Year only when it isn't the current one, so the label fits a 320px phone.
    if (desktopView === "month") {
      return thisYear
        ? d.toLocaleDateString(locale, { month: "long" })
        : d.toLocaleDateString(locale, { month: "long", year: "numeric" });
    }
    if (desktopView === "week") {
      const start = new Date(weekDays[0] + "T00:00:00");
      const end = new Date(weekDays[weekDays.length - 1] + "T00:00:00");
      // Short enough for a phone: "21–27 Sep" (same month) or "28 Sep – 4 Oct"; the year is in Month view.
      return start.getMonth() === end.getMonth()
        ? `${start.getDate()}–${end.toLocaleDateString(locale, { day: "numeric", month: "short" })}`
        : `${start.toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${end.toLocaleDateString(locale, { day: "numeric", month: "short" })}`;
    }
    return thisYear
      ? d.toLocaleDateString(locale, { day: "numeric", month: "long" })
      : d.toLocaleDateString(locale, { dateStyle: "long" });
  }

  const periodNav = (
    <div className={styles.dateNav}>
      <button type="button" className={styles.dateNavButton} onClick={() => shiftPeriod(-1)} aria-label={calendar.previousPeriod}>
        <Icon name="chevronRight" size={16} style={{ transform: "rotate(180deg)" }} />
      </button>
      <span className={styles.dateNavLabel}>{periodLabel()}</span>
      <button type="button" className={styles.dateNavButton} onClick={() => shiftPeriod(1)} aria-label={calendar.nextPeriod}>
        <Icon name="chevronRight" size={16} />
      </button>
      {selectedDate !== workspaceToday ? (
        <button type="button" className={styles.todayButton} onClick={() => setSelectedDate(workspaceToday)}>
          {calendar.today}
        </button>
      ) : null}
    </div>
  );

  const desktopViewTabs: { key: DesktopView; label: string }[] = [
    { key: "day", label: calendar.dayView },
    { key: "week", label: calendar.weekView },
    { key: "month", label: calendar.monthView },
    { key: "staff", label: calendar.staffView },
    { key: "list", label: calendar.listView },
  ];

  const listSection = (
    <div>
      <div className={styles.viewSwitcher}>
        {(["upcoming", "past"] as const).map((scope) => (
          <button
            key={scope}
            type="button"
            className={`${styles.viewTab} ${listScope === scope ? styles.viewTabActive : ""}`}
            onClick={() => setListScope(scope)}
          >
            {scope === "upcoming" ? calendar.listUpcoming : calendar.listPast}
          </button>
        ))}
      </div>
      {listGroups.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyTitle}>{calendar.listEmpty}</span>
        </div>
      ) : (
        listGroups.map((group) => (
          <section key={group.date} className={styles.listGroup}>
            <h2 className={styles.listGroupTitle}>
              {new Date(group.date + "T00:00:00").toLocaleDateString(locale, { dateStyle: "full" })}
            </h2>
            <div className={styles.list}>{group.items.map(renderRow)}</div>
          </section>
        ))
      )}
    </div>
  );

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{calendar.title}</h1>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.historyButton}
            onClick={() => setHistoryOpen(true)}
            aria-label={auditLog.title}
          >
            <Icon name="history" size={18} />
          </button>
          <Button className={styles.newButton} onClick={openCreate}>
            {calendar.newAppointment}
          </Button>
        </div>
      </header>

      {/* ---------------- Mobile ---------------- */}
      <div className={styles.mobileOnly}>
        {/* Same Day/Week/Month/Staff switch as desktop — reuses desktopView,
            no separate mobile calendar engine. */}
        <div className={styles.viewSwitcher}>
          {desktopViewTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`${styles.viewTab} ${desktopView === tab.key ? styles.viewTabActive : ""}`}
              onClick={() => setDesktopView(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className={styles.mobilePeriod}>{periodNav}</div>

        {desktopView === "day" && (
          <div className={styles.dateStrip}>
            {weekStrip.map((iso) => {
              const date = new Date(iso + "T00:00:00");
              const hasAppointments = appointments.some((item) => item.date === iso);
              const active = iso === selectedDate;
              return (
                <button
                  key={iso}
                  type="button"
                  className={`${styles.dateChip} ${active ? styles.dateChipActive : ""}`}
                  onClick={() => setSelectedDate(iso)}
                >
                  <span className={styles.dateChipWeekday}>
                    {calendar.weekdaysShort[date.getDay()]}
                  </span>
                  <span className={styles.dateChipNum}>{date.getDate()}</span>
                  {hasAppointments ? <span className={styles.dateChipDot} /> : null}
                </button>
              );
            })}
          </div>
        )}

        <div className={styles.staffRow}>
          <button
            type="button"
            className={`${styles.staffChip} ${staffFilter === "all" ? styles.staffChipActive : ""}`}
            onClick={() => setStaffFilter("all")}
          >
            {calendar.filterAllStaff}
          </button>
          {staffList.map((name) => (
            <button
              key={name}
              type="button"
              className={`${styles.staffChip} ${staffFilter === name ? styles.staffChipActive : ""}`}
              onClick={() => setStaffFilter(name)}
            >
              {getStaffLabel(name, youLabel)}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={showCancelled}
            className={`${styles.staffChip} ${showCancelled ? styles.staffChipActive : ""}`}
            onClick={toggleShowCancelled}
          >
            {calendar.showCancelled}
          </button>
        </div>
        {hiddenCancelledToday > 0 && (
          <p className={styles.hiddenNote}>{calendar.cancelledHidden.replace("{n}", String(hiddenCancelledToday))}</p>
        )}
        {actionError && (
          <p className={styles.actionError} role="alert">
            {actionError}
          </p>
        )}

        {desktopView === "day" &&
          (dayAppointments.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyTitle}>{calendar.noAppointments}</span>
              <span className={styles.emptyHint}>{calendar.noAppointmentsHint}</span>
            </div>
          ) : (
            <div className={styles.list}>{dayAppointments.map(renderRow)}</div>
          ))}

        {desktopView === "week" && (
          <>
          <p className={styles.scrollHint}>
            {calendar.scrollHint} <Icon name="arrowRight" size={14} />
          </p>
          <div className={styles.weekScroller}>
          <div className={styles.gridScroll} ref={mobileWeekScrollRef}>
            <TimeGrid
              columns={weekColumns}
              services={demoServices}
              locale={locale}
              dashboardMessages={dashboard}
              statusMessages={appointmentStatus}
              onSelect={(a) => setQuickActionsTargetId(a.id)}
            />
          </div>
          </div>
          </>
        )}

        {desktopView === "month" && (
          <>
            <MonthGrid
              compact
              monthAnchor={selectedDate}
              selectedDate={selectedDate}
              countLabel={calendar.dayCount}
              appointments={shownAppointments.filter(
                (a) => staffFilter === "all" || a.staff === staffFilter,
              )}
              weekdaysShort={calendar.weekdaysShort}
              dashboardMessages={dashboard}
              today={workspaceToday}
              // Phones: pick a day and see its appointments right below (no jump to Day view).
              onSelectDay={(date) => setSelectedDate(date)}
            />
            <section className={styles.dayAgenda} aria-live="polite">
              <h2 className={styles.dayAgendaTitle}>
                {new Date(selectedDate + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
              </h2>
              {dayAppointments.length === 0 ? (
                <div className={styles.empty}>
                  <span className={styles.emptyTitle}>{calendar.noAppointments}</span>
                </div>
              ) : (
                <div className={styles.list}>{dayAppointments.map(renderRow)}</div>
              )}
            </section>
          </>
        )}

        {desktopView === "list" && listSection}

        {desktopView === "staff" && (
          <div className={styles.gridScroll}>
            <TimeGrid
              columns={staffColumns}
              services={demoServices}
              locale={locale}
              dashboardMessages={dashboard}
              statusMessages={appointmentStatus}
              onSelect={(a) => setQuickActionsTargetId(a.id)}
            />
          </div>
        )}
      </div>

      {/* ---------------- Desktop: Day / Week / Month / Staff ---------------- */}
      <div className={styles.desktopOnly}>
        <div className={styles.desktopToolbar}>
          <div className={styles.viewSwitcher}>
            {desktopViewTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`${styles.viewTab} ${desktopView === tab.key ? styles.viewTabActive : ""}`}
                onClick={() => setDesktopView(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {periodNav}

          <div className={styles.staffRow} style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`${styles.staffChip} ${staffFilter === "all" ? styles.staffChipActive : ""}`}
              onClick={() => setStaffFilter("all")}
            >
              {calendar.filterAllStaff}
            </button>
            {staffList.map((name) => (
              <button
                key={name}
                type="button"
                className={`${styles.staffChip} ${staffFilter === name ? styles.staffChipActive : ""}`}
                onClick={() => setStaffFilter(name)}
              >
                {getStaffLabel(name, youLabel)}
              </button>
            ))}
          </div>
        </div>

        {desktopView === "day" &&
          (dayAppointments.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyTitle}>{calendar.noAppointments}</span>
              <span className={styles.emptyHint}>{calendar.noAppointmentsHint}</span>
            </div>
          ) : (
            <div className={styles.list}>{dayAppointments.map(renderRow)}</div>
          ))}

        {desktopView === "week" && (
          <div className={styles.gridScroll}>
          <TimeGrid
            columns={weekColumns}
            services={demoServices}
            locale={locale}
            dashboardMessages={dashboard}
            statusMessages={appointmentStatus}
            onSelect={(a) => setQuickActionsTargetId(a.id)}
          />
          </div>
        )}

        {desktopView === "month" && (
          <MonthGrid
            monthAnchor={selectedDate}
            appointments={shownAppointments.filter(
              (a) => staffFilter === "all" || a.staff === staffFilter,
            )}
            weekdaysShort={calendar.weekdaysShort}
            dashboardMessages={dashboard}
            today={workspaceToday}
            onSelectDay={(date) => {
              setSelectedDate(date);
              setDesktopView("day");
            }}
          />
        )}

        {desktopView === "list" && listSection}

        {desktopView === "staff" && (
          <div className={styles.gridScroll}>
          <TimeGrid
            columns={staffColumns}
            services={demoServices}
            locale={locale}
            dashboardMessages={dashboard}
            statusMessages={appointmentStatus}
            onSelect={(a) => setQuickActionsTargetId(a.id)}
          />
          </div>
        )}
      </div>

      <button type="button" className={styles.fab} onClick={openCreate} aria-label={calendar.newAppointment}>
        <Icon name="plus" size={24} />
      </button>

      <AppointmentSheet
        open={sheetOpen}
        onClose={closeSheet}
        onSave={handleSave}
        onDelete={editing ? handleDelete : undefined}
        deleteBlockers={editing ? deleteBlockers : null}
        timeZone={workspaceTimeZone}
        canCorrect={canCorrect}
        locale={locale}
        messages={appointment}
        statusMessages={appointmentStatus}
        conflictMessages={conflict}
        recurrenceMessages={recurrence}
        initialValue={editing}
        defaultDate={selectedDate}
        today={workspaceToday}
        allAppointments={appointments}
        services={demoServices}
        staffList={demoStaff}
        resources={demoResources}
        workingHours={workingHours}
        clients={clients}
        onCreateClient={(client) => createClient(client)}
        prefillClient={prefillClient}
        clientLabelOverride={workspace.clientLabel}
        staffLabelOverride={staffLabelOverride}
        resourceLabelOverride={resourceLabelOverride}
        noResourceLabelOverride={noResourceLabelOverride}
        youLabel={youLabel}
        key={editing?.id ?? "create"}
      />

      <QuickActionsSheet
        open={Boolean(quickActionsTarget)}
        onClose={() => {
          setQuickActionsTargetId(null);
          setArchiveNotice(null);
        }}
        appointment={quickActionsTarget}
        services={demoServices}
        locale={locale}
        messages={quickActions}
        statusMessages={appointmentStatus}
        waitingListMatchCount={lastCancelMatchCount}
        onEdit={() => quickActionsTarget && openEdit(quickActionsTarget)}
        onMove={() => {
          if (quickActionsTarget) setMoveTargetId(quickActionsTarget.id);
          setQuickActionsTargetId(null);
        }}
        onSetStatus={(status) => quickActionsTarget && handleSetStatus(quickActionsTarget, status)}
        onTogglePaid={() => quickActionsTarget && handleTogglePaid(quickActionsTarget)}
        onOpenClient={() => quickActionsTarget && handleOpenClient(quickActionsTarget)}
        onConfirmCancel={() => quickActionsTarget && handleConfirmCancel(quickActionsTarget)}
        onViewWaitingList={() => router.push(`/${workspaceSlug}/waiting-list`)}
        timeZone={workspaceTimeZone}
        canCorrect={canCorrect}
        workspaceSlug={workspaceSlug}
        onRestoreClient={() => quickActionsTarget && handleRestoreClient(quickActionsTarget)}
        archiveBusy={archiveBusy}
        archiveNotice={archiveNotice}
      />

      <MoveAppointmentSheet
        open={Boolean(moveTarget)}
        onClose={() => setMoveTargetId(null)}
        appointment={moveTarget}
        allAppointments={appointments}
        services={demoServices}
        workingHours={workingHours}
        messages={move}
        conflictMessages={conflict}
        onConfirm={(date, time) => moveTarget && handleMoveConfirm(moveTarget, date, time)}
        key={moveTarget?.id ?? "move"}
      />

      <HistorySheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        entries={auditEntries}
        locale={locale}
        messages={auditLog}
      />

      {savedFeedbackVisible && (
        <div className={styles.savedBanner} role="status">
          <Icon name="check" size={16} />
          {appointment.savedFeedback}
        </div>
      )}
    </main>
  );
}
