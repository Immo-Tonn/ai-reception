import { localeMeta, type Locale } from "./locales";

/**
 * Locale-aware formatting — SPEC.md §73/§74. Built on Intl so it works
 * identically in the Next.js web app and later in React Native (Hermes
 * ships Intl support), without a formatting library dependency.
 */

function bcp47(locale: Locale): string {
  return localeMeta[locale].bcp47;
}

/** "45 min", "45 Min.", "45 мин", "45 хв" */
export function formatMinutes(minutes: number, locale: Locale): string {
  return new Intl.NumberFormat(bcp47(locale), { style: "unit", unit: "minute", unitDisplay: "short" }).format(minutes);
}

export function formatDate(
  date: Date | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { dateStyle: "long" },
): string {
  return new Intl.DateTimeFormat(bcp47(locale), options).format(date);
}

/** Calendar days (YYYY-MM-DD) as a readable list: "5 Jan 2027; 12 Jan 2027". */
export function formatDateList(dates: string[], locale: Locale): string {
  return dates.map((iso) => formatDate(new Date(iso + "T00:00:00"), locale, { dateStyle: "medium" })).join("; ");
}

export function formatTime(
  date: Date | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { timeStyle: "short" },
): string {
  return new Intl.DateTimeFormat(bcp47(locale), options).format(date);
}

export function formatDateTime(
  date: Date | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" },
): string {
  return new Intl.DateTimeFormat(bcp47(locale), options).format(date);
}

export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(bcp47(locale), options).format(value);
}

/**
 * `currency` is always explicit (workspace/business setting, §74 — EUR by
 * default for DACH) — never inferred from the interface locale, since the
 * two are independent (a German-language UI can display USD revenue).
 */
export function formatCurrency(
  value: number,
  currency: string,
  locale: Locale,
  options?: Omit<Intl.NumberFormatOptions, "style" | "currency">,
): string {
  return new Intl.NumberFormat(bcp47(locale), {
    currencyDisplay: "narrowSymbol",
    ...options,
    style: "currency",
    currency,
  }).format(value);
}

export function formatRelativeTime(
  value: number,
  unit: Intl.RelativeTimeFormatUnit,
  locale: Locale,
  options?: Intl.RelativeTimeFormatOptions,
): string {
  return new Intl.RelativeTimeFormat(bcp47(locale), options).format(value, unit);
}
