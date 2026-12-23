"use client";

import { useId, useState } from "react";
import { Button, Icon, Input, Sheet } from "@/components/ui";
import { ClientPicker } from "./ClientPicker";
import type { ClientRecord } from "@/features/clients/types";
import { localIsoDate } from "@/lib/date/localIsoDate";
import type {
  Appointment,
  AppointmentStatus,
  FinancialBucket,
  RecurrenceFrequency,
  Visibility,
} from "@/features/appointments/types";
import { SELECTABLE_STATUSES, canTransition, checkInitialStatus, isHistoryCorrection, wallNow, type DeleteBlocker } from "@/features/appointments/statusRules";
import { useFeatureEnabled } from "@/features/workspace/FeatureFlags";
import { financialBucketChoices, visibilityChoices } from "@/features/appointments/simpleOptions";
import { findConflicts, findNextAvailableSlot } from "@/features/appointments/conflicts";
import { planSeries, SeriesPartialSaveError } from "@/features/appointments/series";
import { expandRecurrenceDates } from "@/features/appointments/recurrence";
import { checkAvailability } from "@/features/workingHours/logic";
import type { ServiceDefinition } from "@/features/services/types";
import { getServiceLabel } from "@/features/services/label";
import type { StaffMember } from "@/features/staff/types";
import { getStaffLabel, staffSentence } from "@/features/staff/label";
import { resolveFormStaff } from "@/features/appointments/formStaff";
import type { ResourceDefinition } from "@/features/resources/types";
import { getResourceLabel } from "@/features/resources/label";
import type { WorkingHoursProfile } from "@/features/workingHours/types";
import type { Locale, Messages } from "@/lib/i18n";
import { formatMinutes } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { HealthDataHint } from "@/components/privacy/HealthDataHint";
import { formatDateList } from "@/lib/i18n/format";
import { describeSaveError } from "@/lib/repository/describeSaveError";
import styles from "./AppointmentSheet.module.css";
import { newLocalId } from "@/lib/browser";

export type AppointmentSaveResult =
  | { mode: "create"; appointments: Appointment[]; /** Series dates left out because they are taken. */ skippedDates?: string[] }
  | { mode: "updateOne"; id: string; patch: Partial<Appointment> }
  | { mode: "updateSeries"; seriesId: string; fromDate: string; patch: Partial<Appointment> };

interface AppointmentSheetProps {
  open: boolean;
  onClose: () => void;
  /** May be async (e.g. awaits the repository write) — the sheet stays
   * open and shows an inline error if this rejects, instead of closing
   * on a save that never actually persisted. */
  onSave: (result: AppointmentSaveResult) => void | Promise<void>;
  onDelete?: () => void;
  /** Why this appointment may not be physically deleted; `[]` = may be deleted, `null` = still checking. */
  deleteBlockers?: DeleteBlocker[] | null;
  /** Workspace time zone (null: demo / this machine) — decides which statuses are possible yet. */
  timeZone?: string | null;
  /** May this person correct a recorded outcome (owner / admin / manager)? The server checks it too. */
  canCorrect?: boolean;
  locale: Locale;
  messages: Messages["appointment"];
  statusMessages: Messages["appointmentStatus"];
  conflictMessages: Messages["conflict"];
  recurrenceMessages: Messages["recurrence"];
  initialValue?: Appointment | null;
  defaultDate?: string;
  allAppointments: Appointment[];
  services: ServiceDefinition[];
  staffList: StaffMember[];
  resources: ResourceDefinition[];
  workingHours: WorkingHoursProfile[];
  clients: ClientRecord[];
  onCreateClient: (client: ClientRecord) => Promise<ClientRecord | void> | void;
  prefillClient?: string;
  clientLabelOverride?: string;
  staffLabelOverride?: string;
  resourceLabelOverride?: string;
  noResourceLabelOverride?: string;
  youLabel: string;
  /** Workspace-local today (YYYY-MM-DD); falls back to the browser date. */
  today?: string;
}

function todayIso() {
  return localIsoDate(new Date());
}

const DELETE_BLOCKER_TEXT = {
  has_history: "deleteBlockedHasHistory",
  online_booking: "deleteBlockedOnline",
  invoice: "deleteBlockedInvoice",
  waiting_list: "deleteBlockedWaitingList",
  not_permitted: "deleteBlockedNotPermitted",
} as const;

export function AppointmentSheet({
  open,
  onClose,
  onSave,
  onDelete,
  deleteBlockers = null,
  timeZone = null,
  canCorrect = false,
  locale,
  messages,
  statusMessages,
  conflictMessages,
  recurrenceMessages,
  initialValue,
  defaultDate,
  allAppointments,
  services,
  staffList,
  resources,
  workingHours,
  clients,
  onCreateClient,
  prefillClient,
  clientLabelOverride,
  staffLabelOverride,
  resourceLabelOverride,
  noResourceLabelOverride,
  youLabel,
  today,
}: AppointmentSheetProps) {
  const isEditing = Boolean(initialValue);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isSeries = Boolean(initialValue?.seriesId);

  const [client, setClient] = useState(initialValue?.client ?? prefillClient ?? "");
  const [selectedClientId, setSelectedClientId] = useState<string | undefined>(initialValue?.clientId);
  const [serviceName, setServiceName] = useState(initialValue?.service ?? services[0]?.name ?? "");
  const fieldId = useId();
  const [chosenStaff, setStaff] = useState(initialValue?.staff ?? staffList[0]?.name ?? "");
  const [date, setDate] = useState(initialValue?.date ?? defaultDate ?? today ?? todayIso());
  const [time, setTime] = useState(initialValue?.time ?? "09:00");
  const [duration, setDuration] = useState(
    initialValue?.durationMinutes ?? services[0]?.durationMinutes ?? 30,
  );
  const [price, setPrice] = useState(initialValue?.price ?? services[0]?.price ?? 0);
  const [notes, setNotes] = useState(initialValue?.notes ?? "");
  // Internal appointment (Owner/Staff, this form) defaults to CONFIRMED —
  // only a client-created Public Booking defaults to PENDING (see
  // publicBooking.service.ts). Editing an existing appointment always
  // keeps its own status regardless of this default.
  const [status, setStatus] = useState<AppointmentStatus>(initialValue?.status ?? "confirmed");
  const [resourceId, setResourceId] = useState<string | null>(initialValue?.resourceId ?? null);
  const [visibility, setVisibility] = useState<Visibility>(initialValue?.visibility ?? "normal");
  const financeOn = useFeatureEnabled("finance");
  const [financialBucket, setFinancialBucket] = useState<FinancialBucket>(
    initialValue?.financialBucket ?? "main",
  );
  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceFrequency | "none">("none");
  const [recurrenceCount, setRecurrenceCount] = useState(4);
  const [recurrenceIntervalDays, setRecurrenceIntervalDays] = useState(10);
  const [applyToSeries, setApplyToSeries] = useState(false);
  const [validationError, setValidationError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { messages: allMessages } = useI18n();
  const [saving, setSaving] = useState(false);

  const selectedService = services.find((s) => s.name === serviceName);
  const { staff, options: staffOptions } = resolveFormStaff({
    staffList,
    allowedStaffIds: selectedService?.allowedStaffIds ?? [],
    chosen: chosenStaff,
    keep: initialValue && serviceName === initialValue.service ? initialValue.staff : undefined,
  });
  const selectedStaffId = staffList.find((s) => s.name === staff)?.id;

  // Picking a service fills in its duration/price, but only when creating —
  // editing shouldn't silently overwrite a custom price. (The initial values
  // already come from the first service, so nothing is needed on open.)
  function selectService(name: string) {
    setServiceName(name);
    const next = services.find((s) => s.name === name);
    if (isEditing || !next) return;
    setDuration(next.durationMinutes);
    setPrice(next.price);
    if (!next.requiredResourceType) setResourceId(null);
  }

  const eligibleResources = resources.filter((r) => r.type === selectedService?.requiredResourceType);

  const availability = checkAvailability(selectedStaffId ?? staff, date, time, duration, workingHours, staff);
  const conflict = findConflicts(
    {
      id: initialValue?.id ?? "new",
      staff,
      staffId: selectedStaffId,
      resourceId,
      date,
      time,
      durationMinutes: duration,
      service: serviceName,
      serviceId: selectedService?.id,
    },
    allAppointments,
    services,
  );

  const suggestion =
    (!availability.available || conflict.hasConflict) && staff
      ? findNextAvailableSlot({
          staff,
          resourceId,
          service: serviceName,
          durationMinutes: duration,
          fromDate: date,
          fromTime: time,
          existing: allAppointments,
          services,
          workingHours,
        })
      : null;

  const recurrencePreviewDates =
    !isEditing && recurrenceFreq !== "none"
      ? expandRecurrenceDates(date, {
          frequency: recurrenceFreq,
          intervalDays: recurrenceFreq === "custom" ? recurrenceIntervalDays : undefined,
          count: recurrenceCount,
        })
      : [];

  function applySuggestion() {
    if (!suggestion) return;
    setDate(suggestion.date);
    setTime(suggestion.time);
  }

  // Payment is per occurrence and is edited separately in the calendar.
  function buildBaseFields() {
    // Prefer the id of the client the user actually picked; fall back to a
    // name match only to link a typed name to an existing record.
    const clientId =
      clients.find((c) => c.id === selectedClientId && c.name === client)?.id ??
      clients.find((c) => c.name === client)?.id;
    return {
      client,
      ...(clientId ? { clientId } : {}),
      service: serviceName,
      ...(selectedService ? { serviceId: selectedService.id } : {}),
      staff,
      ...(selectedStaffId ? { staffId: selectedStaffId } : {}),
      resourceId,
      price,
      currency: "EUR",
      notes,
      visibility,
      financialBucket,
      status,
    };
  }

  async function handleSave() {
    setSaveError(null);
    if (!client.trim() || !staff) {
      setValidationError(true);
      return;
    }
    setValidationError(false);

    let result: AppointmentSaveResult;

    if (!isEditing && recurrenceFreq !== "none") {
      const seriesId = `series-${newLocalId()}`;
      const plan = planSeries(
        recurrencePreviewDates,
        (occurrenceDate) => ({
          id: newLocalId(occurrenceDate),
          date: occurrenceDate,
          time,
          durationMinutes: duration,
          seriesId,
          recurrence: {
            frequency: recurrenceFreq,
            intervalDays: recurrenceFreq === "custom" ? recurrenceIntervalDays : undefined,
            count: recurrenceCount,
          },
          paid: false,
          ...buildBaseFields(),
        }),
        allAppointments,
        services,
      );
      if (plan.appointments.length === 0) {
        setSaveError(messages.seriesAllTaken);
        return;
      }
      result = { mode: "create", ...plan };
    } else if (isEditing && initialValue) {
      const patch: Partial<Appointment> = {
        ...buildBaseFields(),
        durationMinutes: duration,
        ...(applyToSeries ? {} : { date, time }),
      };

      result =
        isSeries && applyToSeries && initialValue.seriesId
          ? {
              mode: "updateSeries",
              seriesId: initialValue.seriesId,
              fromDate: initialValue.date,
              patch,
            }
          : { mode: "updateOne", id: initialValue.id, patch: { ...patch, date, time } };
    } else {
      // Single, non-recurring create.
      result = {
        mode: "create",
        appointments: [
          {
            id: newLocalId(),
            date,
            time,
            durationMinutes: duration,
            seriesId: null,
            recurrence: null,
            paid: false,
            ...buildBaseFields(),
          },
        ],
      };
    }

    setSaving(true);
    try {
      await onSave(result);
      onClose();
    } catch (error) {
       
      console.error("Failed to save appointment", error);
      setSaveError(
        error instanceof SeriesPartialSaveError
          ? messages.seriesPartlySaved
              .replace("{saved}", formatDateList(error.savedDates, locale))
              .replace("{unsaved}", formatDateList(error.unsavedDates, locale))
              .replace("{reason}", describeSaveError(error.cause, allMessages.repositoryErrors))
          : describeSaveError(error, allMessages.repositoryErrors),
      );
    } finally {
      setSaving(false);
    }
  }

  const allVisibilityOptions: { value: Visibility; title: string; hint: string }[] = [
    { value: "normal", title: messages.visibilityNormal, hint: messages.visibilityNormalHint },
    { value: "private", title: messages.visibilityPrivate, hint: messages.visibilityPrivateHint },
    {
      value: "ownerOnly",
      title: messages.visibilityOwnerOnly,
      hint: messages.visibilityOwnerOnlyHint,
    },
    { value: "custom", title: messages.visibilityCustom, hint: messages.visibilityCustomHint },
  ];
  // Simple UI: Normal / Private; an advanced value already on the record stays visible and selectable.
  const visibleVisibility = visibilityChoices(initialValue?.visibility);
  const visibilityOptions = allVisibilityOptions.filter((o) => visibleVisibility.includes(o.value));

  const allBucketOptions: { value: FinancialBucket; title: string }[] = [
    { value: "main", title: messages.bucketMain },
    { value: "private", title: messages.bucketPrivate },
    { value: "custom", title: messages.bucketCustom },
  ];
  const visibleBuckets = financialBucketChoices(initialValue?.financialBucket);
  const bucketOptions = allBucketOptions.filter((o) => visibleBuckets.includes(o.value));

  const conflictMessage = conflict.staffConflict
    ? {
        title: conflictMessages.staffTitle,
        description: staffSentence(staff, conflictMessages.staffDescription, conflictMessages.staffDescriptionYou)
          .replace("{client}", conflict.staffConflict.client),
      }
    : conflict.resourceConflict
      ? {
          title: conflictMessages.resourceTitle,
          description: conflictMessages.resourceDescription.replace(
            "{resource}",
            resources.find((r) => r.id === resourceId)?.name ?? "",
          ),
        }
      : !availability.available
        ? {
            title:
              availability.reason === "dayOff"
                ? conflictMessages.dayOffTitle
                : availability.reason === "onBreak"
                  ? conflictMessages.onBreakTitle
                  : availability.reason === "timeOff"
                    ? conflictMessages.timeOffTitle
                    : availability.reason === "blocked"
                      ? conflictMessages.blockedTitle
                      : conflictMessages.outsideHoursTitle,
            description:
              availability.reason === "dayOff"
                ? staffSentence(staff, conflictMessages.dayOffDescription, conflictMessages.dayOffDescriptionYou)
                : availability.reason === "onBreak"
                  ? staffSentence(staff, conflictMessages.onBreakDescription, conflictMessages.onBreakDescriptionYou)
                  : availability.reason === "timeOff"
                    ? staffSentence(staff, conflictMessages.timeOffDescription, conflictMessages.timeOffDescriptionYou)
                    : availability.reason === "blocked"
                      ? conflictMessages.blockedDescription.replace("{staff}", staff)
                      : staffSentence(staff, conflictMessages.outsideHoursDescription, conflictMessages.outsideHoursDescriptionYou),
          }
        : null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isEditing ? messages.editTitle : messages.createTitle}
    >
      <div className={styles.form}>
        <ClientPicker
          clients={clients}
          value={client}
          onSelect={(selectedClient) => {
            setClient(selectedClient.name);
            setSelectedClientId(selectedClient.id);
          }}
          onCreateClient={onCreateClient}
          messages={messages}
          clientLabelOverride={clientLabelOverride}
        />

        <div className={styles.field}>
          <label className={styles.label} htmlFor={`${fieldId}-service`}>{messages.serviceLabel}</label>
          <select id={`${fieldId}-service`} suppressHydrationWarning
            className={styles.select}
            value={serviceName}
            onChange={(event) => selectService(event.target.value)}
          >
            {services.map((item) => (
              <option key={item.id} value={item.name}>
                {getServiceLabel(item, locale)}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor={`${fieldId}-staff`}>{staffLabelOverride ?? messages.staffLabel}</label>
          <select id={`${fieldId}-staff`} suppressHydrationWarning
            className={styles.select}
            value={staff}
            onChange={(event) => setStaff(event.target.value)}
          >
            {staffOptions.map((name) => (
              <option key={name} value={name}>
                {getStaffLabel(name, youLabel)}
              </option>
            ))}
          </select>
        </div>

        {selectedService?.requiredResourceType && (
          <div className={styles.field}>
            <label className={styles.label} htmlFor={`${fieldId}-resource`}>{resourceLabelOverride ?? messages.resourceLabel}</label>
            <select id={`${fieldId}-resource`} suppressHydrationWarning
              className={styles.select}
              value={resourceId ?? ""}
              onChange={(event) => setResourceId(event.target.value || null)}
            >
              <option value="">{noResourceLabelOverride ?? messages.resourceNone}</option>
              {eligibleResources.map((item) => (
                <option key={item.id} value={item.id}>
                  {getResourceLabel(item, locale)}
                </option>
              ))}
            </select>
          </div>
        )}

        {isSeries && (
          <div className={styles.section}>
            <span className={styles.sectionLabel}>{recurrenceMessages.applyToTitle}</span>
            <div className={styles.optionRow}>
              <button
                type="button"
                className={`${styles.option} ${!applyToSeries ? styles.optionSelected : ""}`}
                onClick={() => setApplyToSeries(false)}
              >
                <span className={styles.optionTitle}>{recurrenceMessages.editThisOne}</span>
                <span className={styles.optionCheck}>
                  <Icon name="check" size={12} />
                </span>
              </button>
              <button
                type="button"
                className={`${styles.option} ${applyToSeries ? styles.optionSelected : ""}`}
                onClick={() => setApplyToSeries(true)}
              >
                <span className={styles.optionTitle}>{recurrenceMessages.editSeries}</span>
                <span className={styles.optionCheck}>
                  <Icon name="check" size={12} />
                </span>
              </button>
            </div>
          </div>
        )}

        <div className={styles.row2}>
          <Input
            label={messages.dateLabel}
            type="date"
            value={date}
            disabled={applyToSeries}
            onChange={(event) => setDate(event.target.value)}
          />
          <Input
            label={messages.timeLabel}
            type="time"
            value={time}
            disabled={applyToSeries}
            onChange={(event) => setTime(event.target.value)}
          />
        </div>

        <div className={styles.row2}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor={`${fieldId}-duration`}>{messages.durationLabel}</label>
            <select id={`${fieldId}-duration`} suppressHydrationWarning
              className={styles.select}
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
            >
              {[15, 30, 45, 60, 90, 120].map((value) => (
                <option key={value} value={value}>
                  {formatMinutes(value, locale)}
                </option>
              ))}
            </select>
          </div>
          <Input
            label={messages.priceLabel}
            type="number"
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(Number(event.target.value))}
          />
        </div>

        {conflictMessage && (
          <div className={styles.warningCard}>
            <span className={styles.warningTitle}>
              <Icon name="close" size={14} />
              {conflictMessage.title}
            </span>
            <span className={styles.warningDescription}>{conflictMessage.description}</span>
            {suggestion ? (
              <>
                <span className={styles.warningDescription}>
                  {conflictMessages.suggestedSlot
                    .replace("{date}", suggestion.date)
                    .replace("{time}", suggestion.time)}
                </span>
                <Button size="sm" className={styles.warningAction} onClick={applySuggestion}>
                  {conflictMessages.useSuggested}
                </Button>
              </>
            ) : (
              <span className={styles.warningDescription}>{conflictMessages.noSlotFound}</span>
            )}
          </div>
        )}

        {!isEditing && (
          <div className={styles.section}>
            <label className={styles.sectionLabel} htmlFor={`${fieldId}-repeat`}>{messages.recurrenceLabel}</label>
            <select id={`${fieldId}-repeat`} suppressHydrationWarning
              className={styles.select}
              value={recurrenceFreq}
              onChange={(event) =>
                setRecurrenceFreq(event.target.value as RecurrenceFrequency | "none")
              }
            >
              <option value="none">{recurrenceMessages.none}</option>
              <option value="weekly">{recurrenceMessages.weekly}</option>
              <option value="biweekly">{recurrenceMessages.biweekly}</option>
              <option value="monthly">{recurrenceMessages.monthly}</option>
              <option value="custom">{recurrenceMessages.custom}</option>
            </select>

            {recurrenceFreq !== "none" && (
              <>
                <div className={styles.recurrenceRow}>
                  {recurrenceFreq === "custom" && (
                    <Input
                      label={`${recurrenceMessages.every} (${recurrenceMessages.days})`}
                      type="number"
                      value={recurrenceIntervalDays}
                      onChange={(event) => setRecurrenceIntervalDays(Number(event.target.value))}
                    />
                  )}
                  <Input
                    label={recurrenceMessages.occurrences}
                    type="number"
                    value={recurrenceCount}
                    onChange={(event) => setRecurrenceCount(Number(event.target.value))}
                  />
                </div>
                <span className={styles.recurrencePreview}>
                  {recurrencePreviewDates.join(" · ")}
                </span>
              </>
            )}
          </div>
        )}

        <div className={styles.field}>
          <label className={styles.label} htmlFor={`${fieldId}-notes`}>{messages.notesLabel}</label>
          <textarea id={`${fieldId}-notes`} suppressHydrationWarning
            className={styles.textarea}
            placeholder={messages.notesPlaceholder}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            aria-describedby="appointment-notes-health-hint"
          />
          <HealthDataHint id="appointment-notes-health-hint" />
        </div>

        <div className={styles.section}>
          <span className={styles.sectionLabel}>{messages.statusLabel}</span>
          <div className={styles.statusRow}>
            {[...SELECTABLE_STATUSES, ...(SELECTABLE_STATUSES.includes(status) ? [] : [status])].map((value) => {
              // Same rules as the server: completed / no-show only once the appointment has started, etc.
              const now = wallNow(timeZone);
              const allowed =
                value === status ||
                (isEditing && initialValue
                  ? canTransition(initialValue, value, now) && (canCorrect || !isHistoryCorrection(initialValue.status, value))
                  : checkInitialStatus({ date, time }, value, now));
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!allowed}
                  aria-disabled={!allowed}
                  title={allowed ? undefined : messages.statusNotPossibleHint}
                  className={`${styles.statusChip} ${status === value ? styles.statusChipActive : ""} ${allowed ? "" : styles.statusChipDisabled}`}
                  onClick={() => setStatus(value)}
                >
                  {statusMessages[value]}
                </button>
              );
            })}
          </div>
          <span className={styles.sectionHint}>{messages.statusRulesHint}</span>
        </div>

        <div className={styles.section}>
          <span className={styles.sectionLabel}>{messages.visibilityLabel}</span>
          <span className={styles.sectionHint}>{messages.visibilitySectionHint}</span>
          <div className={styles.optionRow}>
            {visibilityOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`${styles.option} ${visibility === option.value ? styles.optionSelected : ""}`}
                onClick={() => setVisibility(option.value)}
              >
                <span className={styles.optionBody}>
                  <span className={styles.optionTitle}>{option.title}</span>
                  <span className={styles.optionHint}>{option.hint}</span>
                </span>
                <span className={styles.optionCheck}>
                  <Icon name="check" size={12} />
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Finance is switched off for this product stage: the stored value is kept, only the choice is hidden. */}
        {financeOn && (
        <div className={styles.section}>
          <span className={styles.sectionLabel}>{messages.financialBucketLabel}</span>
          <span className={styles.sectionHint}>{messages.financialBucketSectionHint}</span>
          <div className={styles.optionRow}>
            {bucketOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`${styles.option} ${financialBucket === option.value ? styles.optionSelected : ""}`}
                onClick={() => setFinancialBucket(option.value)}
              >
                <span className={styles.optionBody}>
                  <span className={styles.optionTitle}>{option.title}</span>
                </span>
                <span className={styles.optionCheck}>
                  <Icon name="check" size={12} />
                </span>
              </button>
            ))}
          </div>
          <span className={styles.separationNote}>{messages.separationNote}</span>
        </div>
        )}

        {(validationError || saveError) && (
          <div className={styles.warningCard}>
            <span className={styles.warningTitle}>
              <Icon name="close" size={14} />
              {validationError ? messages.validationRequired : saveError}
            </span>
          </div>
        )}

        {isEditing && onDelete && deleteBlockers && deleteBlockers.length > 0 ? (
          <div className={styles.deleteInfo} role="note">
            <span className={styles.deleteInfoTitle}>{messages.deleteBlockedTitle}</span>
            <ul className={styles.deleteInfoList}>
              {deleteBlockers.map((b) => (
                <li key={b}>{messages[DELETE_BLOCKER_TEXT[b]]}</li>
              ))}
            </ul>
            {/* Only when cancelling is actually possible (a past outcome stays as it is). */}
            {initialValue && canTransition(initialValue, "cancelled", wallNow(timeZone)) && (canCorrect || !isHistoryCorrection(initialValue.status, "cancelled")) ? <span>{messages.deleteCancelInstead}</span> : null}
          </div>
        ) : null}

        {confirmingDelete && onDelete ? (
          <div className={styles.warningCard} role="alertdialog" aria-label={messages.deleteConfirmTitle}>
            <span className={styles.warningTitle}>{messages.deleteConfirmTitle}</span>
            <span>{messages.deleteConfirmText}</span>
            <div className={styles.actions}>
              <Button variant="destructive" onClick={() => { setConfirmingDelete(false); onDelete(); }}>
                {messages.deleteConfirm}
              </Button>
              <Button variant="secondary" onClick={() => setConfirmingDelete(false)}>
                {messages.deleteKeep}
              </Button>
            </div>
          </div>
        ) : null}

        <div className={styles.actions}>
          {isEditing && onDelete && deleteBlockers && deleteBlockers.length === 0 && !confirmingDelete ? (
            <Button variant="secondary" className={styles.deleteButton} onClick={() => setConfirmingDelete(true)}>
              {messages.deleteMistake}
            </Button>
          ) : null}
          <Button fullWidth onClick={handleSave} disabled={saving}>
            {messages.save}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
