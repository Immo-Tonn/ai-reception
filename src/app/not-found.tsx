import type { Metadata } from "next";
import Link from "next/link";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import styles from "./error.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { notFoundPage } = getMessages(await getRequestLocale());
  return { title: `${notFoundPage.title} — LiveTermin` };
}

/** Unknown address, unknown business or a workspace the visitor may not open: one calm answer for all. */
export default async function NotFound() {
  const { notFoundPage } = getMessages(await getRequestLocale());

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      <div className={styles.content}>
        <h1 className={styles.title}>{notFoundPage.title}</h1>
        <p className={styles.text}>{notFoundPage.text}</p>
        <Link href="/" className={styles.primaryLink}>
          {notFoundPage.home}
        </Link>
        <Link href="/client/book" className={styles.secondaryLink}>
          {notFoundPage.book}
        </Link>
      </div>
    </main>
  );
}
