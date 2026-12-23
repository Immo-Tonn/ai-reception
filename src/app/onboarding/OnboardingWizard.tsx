"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CopyField } from "@/app/(app)/[workspaceSlug]/settings/CopyField";
import { Button, Icon, Input } from "@/components/ui";
import { WorkBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { formatCurrency, formatMinutes } from "@/lib/i18n/format";
import type { Locale, Messages } from "@/lib/i18n";
import { completeOnboardingAction } from "@/server/actions/onboarding.actions";
import styles from "./page.module.css";

type Messages_ = Messages["onboarding"];

type IndustryKey =
  | "industryBeauty"
  | "industryCleaning"
  | "industryAuto"
  | "industryRepair"
  | "industryPhotography"
  | "industryEducation"
  | "industryConsulting"
  | "industryAgency"
  | "industryFitness"
  | "industryOther";

const industries: IndustryKey[] = [
  "industryBeauty",
  "industryCleaning",
  "industryAuto",
  "industryRepair",
  "industryPhotography",
  "industryEducation",
  "industryConsulting",
  "industryAgency",
  "industryFitness",
  "industryOther",
];

interface Service {
  name: string;
  duration: string;
  price: string;
}

const TOTAL_STEPS = 4;
/** Everything is saved when this step is left; there is no way back after that. */
const HOURS_STEP = 2;
const READY_STEP = 3;

/** `workspaces.industry` is free text, not the 4-preset demo `IndustryKey`
 * vocabulary — these are just stable slugs for what was picked. */
const industrySlugs: Record<IndustryKey, string> = {
  industryBeauty: "beauty",
  industryCleaning: "cleaning",
  industryAuto: "auto",
  industryRepair: "repair",
  industryPhotography: "photography",
  industryEducation: "education",
  industryConsulting: "consulting",
  industryAgency: "agency",
  industryFitness: "fitness",
  industryOther: "other",
};

/** "25,50" and "25.50" are the same price. */
const parsePrice = (value: string) => Number(value.trim().replace(",", ".")) || 0;
const parseMinutes = (value: string) => Math.round(Number(value.trim().replace(",", "."))) || 30;

/**
 * Four short steps right after sign-up: line of business, services, working hours (information only,
 * the workspace already has them), and the finished booking link.
 */
export function OnboardingWizard({
  messages,
  copyLabels,
  locale,
  workspaceSlug,
  bookingUrl,
  helpLabel,
}: {
  messages: Messages_;
  copyLabels: { copy: string; copied: string; copyFailed: string };
  locale: Locale;
  workspaceSlug: string;
  /** Public booking page of this business; null when the app has no public address. */
  bookingUrl: string | null;
  /** Link to the step-by-step guide, shown on the last step. */
  helpLabel: string;
}) {
  const [step, setStep] = useState(0);
  const [industry, setIndustry] = useState<IndustryKey | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [draft, setDraft] = useState<Service>({ name: "", duration: "", price: "" });
  const [saveError, setSaveError] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const progress = ((step + 1) / TOTAL_STEPS) * 100;

  function goBack() {
    setSaveError(false);
    setStep((value) => Math.max(0, value - 1));
  }

  function save() {
    if (!industry) return;
    setSaveError(false);
    startSaving(async () => {
      const result = await completeOnboardingAction(workspaceSlug, {
        industry: industrySlugs[industry],
        bookingMode: "appointments",
        services: services.map((service) => ({
          name: service.name.trim(),
          durationMinutes: parseMinutes(service.duration),
          price: parsePrice(service.price),
        })),
        useDefaultHours: true,
      });
      if (result.ok) setStep(READY_STEP);
      else setSaveError(true);
    });
  }

  function addService() {
    if (!draft.name.trim()) return;
    setServices((value) => [...value, draft]);
    setDraft({ name: "", duration: "", price: "" });
  }

  function goNext() {
    addService(); // a typed service counts even without pressing "add"
    if (step === HOURS_STEP) return save();
    setSaveError(false);
    setStep((value) => value + 1);
  }

  const canContinue = step > 0 || industry !== null;

  return (
    <div className={styles.screen}>
      <WorkBackground />
      <header className={styles.header}>
        <button
          type="button"
          className={styles.backButton}
          onClick={goBack}
          aria-label={messages.back}
          disabled={isSaving}
          style={step === 0 || step === READY_STEP ? { visibility: "hidden" } : undefined}
        >
          <Icon name="arrowLeft" size={18} strokeWidth={1.8} />
        </button>
        <div className={styles.progressTrack}>
          <div className={styles.progressFill} style={{ width: `${progress}%` }} />
        </div>
        <span className={styles.stepLabel}>
          {messages.stepLabel
            .replace("{current}", String(step + 1))
            .replace("{total}", String(TOTAL_STEPS))}
        </span>
      </header>

      <div className={styles.content}>
        {saveError && (
          <p className={styles.formError} role="alert">
            {messages.saveError}
          </p>
        )}
        {step === 0 && (
          <>
            <h1 className={styles.stepTitle}>{messages.industryTitle}</h1>
            <p className={styles.stepSubtitle}>{messages.industrySubtitle}</p>
            <div className={styles.optionGrid}>
              {industries.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`${styles.optionCard} ${industry === key ? styles.optionCardSelected : ""}`}
                  aria-pressed={industry === key}
                  onClick={() => setIndustry(key)}
                >
                  <span className={styles.optionTitle}>{messages[key]}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 className={styles.stepTitle}>{messages.servicesTitle}</h1>
            <p className={styles.stepSubtitle}>{messages.servicesSubtitle}</p>

            {services.length > 0 && (
              <div className={styles.serviceList}>
                {services.map((service, index) => (
                  <div key={`${service.name}-${index}`} className={styles.serviceRow}>
                    <span className={styles.serviceRowName}>{service.name}</span>
                    <span className={styles.serviceRowMeta}>
                      {formatMinutes(parseMinutes(service.duration), locale)} · {formatCurrency(parsePrice(service.price), "EUR", locale)}
                    </span>
                    <button
                      type="button"
                      className={styles.serviceRemove}
                      aria-label={`${messages.removeService}: ${service.name}`}
                      onClick={() => setServices((value) => value.filter((_, i) => i !== index))}
                    >
                      <Icon name="close" size={16} strokeWidth={1.8} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.serviceForm}>
              <Input
                label={messages.serviceNamePlaceholder}
                value={draft.name}
                onChange={(event) => setDraft((d) => ({ ...d, name: event.target.value }))}
              />
              <Input
                label={messages.serviceDurationPlaceholder}
                inputMode="numeric"
                value={draft.duration}
                onChange={(event) => setDraft((d) => ({ ...d, duration: event.target.value }))}
              />
              <Input
                label={messages.servicePricePlaceholder}
                inputMode="decimal"
                value={draft.price}
                onChange={(event) => setDraft((d) => ({ ...d, price: event.target.value }))}
              />
            </div>
            <Button variant="secondary" type="button" onClick={addService}>
              {messages.addService}
            </Button>
          </>
        )}

        {step === HOURS_STEP && (
          <>
            <h1 className={styles.stepTitle}>{messages.hoursTitle}</h1>
            <p className={styles.stepSubtitle}>{messages.hoursSubtitle}</p>
            <div className={styles.hoursCard}>
              <div>
                <div className={styles.hoursLabel}>{messages.hoursDefault}</div>
                <div className={styles.hoursValue}>{messages.hoursWeekend}</div>
              </div>
              <Icon name="check" size={18} />
            </div>
          </>
        )}

        {step === READY_STEP && (
          <>
            <h1 className={styles.stepTitle}>{messages.readyTitle}</h1>
            <p className={styles.stepSubtitle}>{services.length > 0 ? messages.readySubtitle : messages.readyNoServices}</p>
            {bookingUrl && (
              <CopyField label={messages.readyLinkLabel} hint={messages.readyLinkHint} value={bookingUrl} labels={copyLabels} />
            )}
            {services.length === 0 && (
              <Link href={`/${workspaceSlug}/settings/services`} className={styles.readyLink}>
                {messages.readyAddServices}
              </Link>
            )}
            <Link href="/help/business" className={styles.readyLink}>
              {helpLabel}
            </Link>
          </>
        )}
      </div>

      <div className={styles.footer}>
        {step === READY_STEP ? (
          <Link href={`/${workspaceSlug}/today`} className={styles.finishLink}>
            {messages.finish}
          </Link>
        ) : (
          <Button className={styles.footerNext} fullWidth onClick={goNext} disabled={!canContinue || isSaving}>
            {isSaving ? messages.saving : step === 1 && services.length === 0 && !draft.name.trim() ? messages.skip : messages.next}
          </Button>
        )}
      </div>
    </div>
  );
}
