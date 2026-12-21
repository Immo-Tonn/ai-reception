import { Icon } from "@/components/ui";
import type { Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/i18n/format";
import styles from "./DatePager.module.css";

/** "14 Dec – 10 Jan" with earlier / later buttons above a date strip. Hidden when everything fits on one page. */
export function DatePager({
  days,
  page,
  pageCount,
  locale,
  messages,
  onPage,
}: {
  /** The days shown now. */
  days: string[];
  page: number;
  pageCount: number;
  locale: Locale;
  messages: { earlierDays: string; laterDays: string };
  onPage: (page: number) => void;
}) {
  if (pageCount <= 1 || days.length === 0) return null;
  const label = (iso: string) => formatDate(new Date(iso + "T00:00:00"), locale, { day: "numeric", month: "short" });
  return (
    <div className={styles.pager}>
      <button type="button" className={styles.button} aria-label={messages.earlierDays} disabled={page === 0} onClick={() => onPage(page - 1)}>
        <Icon name="arrowLeft" size={16} strokeWidth={1.8} />
      </button>
      <span aria-live="polite">
        {label(days[0])} – {label(days[days.length - 1])}
      </span>
      <button type="button" className={styles.button} aria-label={messages.laterDays} disabled={page >= pageCount - 1} onClick={() => onPage(page + 1)}>
        <Icon name="arrowRight" size={16} strokeWidth={1.8} />
      </button>
    </div>
  );
}
