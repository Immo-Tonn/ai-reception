import Link from "next/link";
import styles from "./HelpLink.module.css";

/**
 * The visible way to the step-by-step guides. Deliberately not a button: a coloured question mark and
 * an underlined line, so it never competes with the real actions next to it.
 */
export function HelpLink({
  href,
  label,
  hint,
  newTab = false,
}: {
  href: "/help" | "/help/business" | "/help/client";
  label: string;
  /** Small question above the label; also switches to the larger size of the first screen. */
  hint?: string;
  /** For forms: the visitor keeps what is already filled in. */
  newTab?: boolean;
}) {
  return (
    <Link href={href} className={`${styles.link} ${hint ? styles.large : ""}`} {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>
      <svg className={styles.mark} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" />
        <path d="M8.9 9.3a3.1 3.1 0 1 1 4.6 2.7c-1 .5-1.5 1.1-1.5 2.1v.2M12 17.4v.01" />
      </svg>
      <span className={styles.text}>
        {hint ? <span className={styles.hint}>{hint}</span> : null}
        <span className={styles.label}>{label}</span>
      </span>
    </Link>
  );
}
