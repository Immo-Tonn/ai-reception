"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../Icon/Icon";
import { locales, localeMeta, LOCALE_COOKIE, type Locale } from "@/lib/i18n";
import { languageLabelFor } from "@/lib/i18n/uiLabels";
import styles from "./LanguageSwitcher.module.css";
import { writePreferenceCookie } from "@/lib/browser";

export function LanguageSwitcher({ currentLocale }: { currentLocale: Locale }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function selectLocale(locale: Locale) {
    writePreferenceCookie(LOCALE_COOKIE, locale);
    setOpen(false);
    router.refresh();
  }

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        onClick={() => setOpen((value) => !value)}
        aria-label={`${languageLabelFor(currentLocale)}: ${localeMeta[currentLocale].nativeLabel}`}
        aria-expanded={open}
      >
        <Icon name="globe" size={16} />
        <span className={styles.triggerLabel}>{currentLocale}</span>
        <Icon name="chevronDown" size={14} />
      </button>

      {open ? (
        <div className={styles.menu} role="group" aria-label={languageLabelFor(currentLocale)}>
          {locales.map((locale) => (
            <button
              key={locale}
              type="button"
              aria-current={locale === currentLocale ? "true" : undefined}
              className={styles.option}
              onClick={() => selectLocale(locale)}
            >
              {localeMeta[locale].nativeLabel}
              {locale === currentLocale ? (
                <span className={styles.optionCheck}>
                  <Icon name="check" size={16} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
