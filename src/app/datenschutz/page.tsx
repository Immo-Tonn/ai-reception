import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage/LegalPage";
import styles from "@/components/legal/LegalPage/LegalPage.module.css";
import { datenschutzApproved, datenschutzLastUpdated, datenschutzSections } from "@/content/legal/datenschutz";
import {
  GOOGLE_API_USER_DATA_POLICY_URL,
  GOOGLE_CALENDAR_SECTION_ID,
  googleCalendarIntegrationLive,
  googleCalendarPrivacy,
} from "@/content/legal/googleCalendarPrivacy";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";

export async function generateMetadata(): Promise<Metadata> {
  const { legal } = getMessages(await getRequestLocale());
  return {
    title: `${legal.datenschutzTitle} — LiveTermin`,
    description: legal.datenschutzDescription,
    alternates: { canonical: "/datenschutz" },
    robots: { index: true, follow: true },
  };
}

/**
 * Public, no auth. While `datenschutzApproved` is false a banner says the legal
 * review is pending, and `npm run check:legal` fails the release check.
 */
export default async function DatenschutzPage() {
  const locale = await getRequestLocale();
  const { legal } = getMessages(locale);
  const gcal = googleCalendarPrivacy[locale];

  return (
    <LegalPage title={legal.datenschutzTitle}>
      {!datenschutzApproved ? (
        <div className={styles.banner} role="note">
          <p className={styles.bannerTitle}>{legal.datenschutzDraftTitle}</p>
          <p className={styles.bannerBody}>{legal.datenschutzDraftBody}</p>
        </div>
      ) : null}

      <p className={styles.meta}>
        {legal.lastUpdatedLabel}: {datenschutzLastUpdated ?? legal.lastUpdatedPending}
      </p>

      <nav className={styles.toc} aria-labelledby="toc-title">
        <h2 id="toc-title" className={styles.tocTitle}>
          {legal.tocTitle}
        </h2>
        <ol className={styles.tocList}>
          {datenschutzSections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className={styles.tocLink}>
                {s.title}
              </a>
            </li>
          ))}
          <li>
            <a href={`#${GOOGLE_CALENDAR_SECTION_ID}`} className={styles.tocLink}>
              {gcal.title}
            </a>
          </li>
        </ol>
      </nav>

      {datenschutzSections.map((s) => (
        <section key={s.id} id={s.id} className={styles.section} aria-labelledby={`h-${s.id}`}>
          <h2 id={`h-${s.id}`} className={styles.sectionTitle}>
            {s.title}
          </h2>
          {s.blocks.map((block, i) => (
            <div key={block.heading ?? i}>
              {block.heading && <h3 className={styles.subTitle}>{block.heading}</h3>}
              {block.paragraphs?.map((t) => (
                <p key={t} className={styles.text}>{t}</p>
              ))}
              {block.items && (
                <ul className={styles.list}>
                  {block.items.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      ))}

      {/* Drafted from the implementation; open legal questions stay in googleCalendarPrivacy.ts, not on the page. */}
      <section id={GOOGLE_CALENDAR_SECTION_ID} className={styles.section} aria-labelledby={`h-${GOOGLE_CALENDAR_SECTION_ID}`}>
        <h2 id={`h-${GOOGLE_CALENDAR_SECTION_ID}`} className={styles.sectionTitle}>
          {gcal.title}
        </h2>
        {!googleCalendarIntegrationLive && <p className={styles.text}><strong>{gcal.notLiveNote}</strong></p>}
        {gcal.blocks.map((block) => (
          <div key={block.heading}>
            <h3 className={styles.subTitle}>{block.heading}</h3>
            {block.paragraphs?.map((t) => (
              <p key={t} className={styles.text}>{t}</p>
            ))}
            {block.items && (
              <ul className={styles.list}>
                {block.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
            {block.after?.map((t) => (
              <p key={t} className={styles.text}>{t}</p>
            ))}
          </div>
        ))}
        <p className={styles.text}>
          <a href={GOOGLE_API_USER_DATA_POLICY_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
            {gcal.policyLinkLabel}
          </a>
        </p>
      </section>
    </LegalPage>
  );
}
