"use client";

import { useEffect } from "react";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { reportBrowserError } from "@/components/layout/ErrorReporter/report";
import { Button } from "@/components/ui/Button/Button";
import { useI18n } from "@/lib/i18n/I18nProvider";
import styles from "./error.module.css";

/** Shown when a page breaks: calm message, "try again", and a report to the operator. */
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { messages } = useI18n();
  useEffect(() => reportBrowserError(error), [error]);

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      <div className={styles.content}>
        <h1 className={styles.title}>{messages.errorPage.title}</h1>
        <p className={styles.text}>{messages.errorPage.text}</p>
        <Button onClick={reset}>{messages.errorPage.retry}</Button>
      </div>
    </main>
  );
}
