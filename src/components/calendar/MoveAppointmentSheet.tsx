"use client";

import { staffSentence } from "@/features/staff/label";
import { useState } from "react";
import { Button, Input, Sheet } from "@/components/ui";
import type { Appointment } from "@/features/appointments/types";
import { findConflicts } from "@/features/appointments/conflicts";
import { checkAvailability } from "@/features/workingHours/logic";
import type { ServiceDefinition } from "@/features/services/types";
import type { WorkingHoursProfile } from "@/features/workingHours/types";
import type { Locale, Messages } from "@/lib/i18n";
import { formatDate } from "@/lib/i18n/format";
import styles from "./MoveAppointmentSheet.module.css";

export function MoveAppointmentSheet({
  open,
  onClose,
  appointment,
  allAppointments,
  services,
  workingHours,
  locale,
  messages,
  conflictMessages,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  appointment: Appointment | null;
  allAppointments: Appointment[];
  services: ServiceDefinition[];
  workingHours: WorkingHoursProfile[];
  locale: Locale;
  messages: Messages["move"];
  conflictMessages: Messages["conflict"];
  onConfirm: (date: string, time: string) => void;
}) {
  const [date, setDate] = useState(appointment?.date ?? "");
  const [time, setTime] = useState(appointment?.time ?? "");
  const [confirming, setConfirming] = useState(false);

  if (!appointment) return null;

  const availability = checkAvailability(
    appointment.staffId ?? appointment.staff,
    date,
    time,
    appointment.durationMinutes,
    workingHours,
    appointment.staff,
  );
  const conflict = findConflicts(
    {
      id: appointment.id,
      staff: appointment.staff,
      staffId: appointment.staffId,
      serviceId: appointment.serviceId,
      resourceId: appointment.resourceId,
      date,
      time,
      durationMinutes: appointment.durationMinutes,
      service: appointment.service,
    },
    allAppointments,
    services,
  );
  const blocked = !date || !time || !availability.available || conflict.hasConflict;

  function handleClose() {
    setConfirming(false);
    onClose();
  }

  return (
    <Sheet open={open} onClose={handleClose} title={messages.title}>
      {!confirming ? (
        <div className={styles.form}>
          <div className={styles.currentSlot}>
            <div className={styles.currentSlotLabel}>{messages.currentSlot}</div>
            {formatDate(new Date(appointment.date + "T00:00:00"), locale, { dateStyle: "medium" })} · {appointment.time}
          </div>

          <div className={styles.row2}>
            <Input
              label={messages.newDate}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
            <Input
              label={messages.newTime}
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
            />
          </div>

          {blocked && (
            <div className={styles.warningCard}>
              {conflict.staffConflict
                ? staffSentence(appointment.staff, conflictMessages.staffDescription, conflictMessages.staffDescriptionYou)
                    .replace("{client}", conflict.staffConflict.client)
                : !availability.available
                  ? staffSentence(appointment.staff, conflictMessages.outsideHoursDescription, conflictMessages.outsideHoursDescriptionYou)
                  : null}
            </div>
          )}

          <Button fullWidth disabled={blocked} onClick={() => setConfirming(true)}>
            {messages.confirm}
          </Button>
        </div>
      ) : (
        <div className={styles.confirmBox}>
          <p className={styles.confirmDescription}>
            {messages.confirmDescription
              .replace("{client}", appointment.client)
              .replace("{fromTime}", appointment.time)
              .replace("{toTime}", time)
              .replace("{toDate}", formatDate(new Date(date + "T00:00:00"), locale, { day: "numeric", month: "long" }))}
          </p>
          <div className={styles.confirmActions}>
            <Button variant="secondary" fullWidth onClick={() => setConfirming(false)}>
              {messages.cancel}
            </Button>
            <Button
              fullWidth
              onClick={() => {
                onConfirm(date, time);
                handleClose();
              }}
            >
              {messages.confirm}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
