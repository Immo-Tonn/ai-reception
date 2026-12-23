import Link from "next/link";
import type { Metadata } from "next";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { BackLink, Icon } from "@/components/ui";
import { helpTexts } from "@/content/help/texts";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import styles from "./[audience]/page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: `${getMessages(locale).nav.howToUse} — LiveTermin`, description: helpTexts[locale].linkHint, alternates: { canonical: "/help" } };
}

/** Opened from the first screen, where it is not known yet who the visitor is. */
export default async function HelpChoicePage() {
  const locale = await getRequestLocale();
  const text = helpTexts[locale];

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      <div className={styles.topBar}>
        <BackLink href="/" label={getMessages(locale).notFoundPage.home} />
        <Preferences />
      </div>
      <div className={styles.body}>
        <h1 className={styles.title}>{getMessages(locale).nav.howToUse}</h1>
        <p className={styles.intro}>{text.choose.question}</p>
        {(["client", "business"] as const).map((audience) => (
          <Link key={audience} href={`/help/${audience}`} className={`${styles.topic} ${styles.summary} ${styles.choice}`}>
            <span className={styles.topicTitle}>{text.choose[audience]}</span>
            <span className={styles.chevron}>
              <Icon name="chevronRight" size={18} />
            </span>
          </Link>
        ))}
      </div>
      <PublicFooter />
    </main>
  );
}
