import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { BackLink, Icon } from "@/components/ui";
import { getGuide, isAudience, type Spot } from "@/content/help/guides";
import { helpTexts } from "@/content/help/texts";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { getSignedInHomeSlug } from "@/server/auth/signedInHome";
import styles from "./page.module.css";

type Props = { params: Promise<{ audience: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { audience } = await params;
  if (!isAudience(audience)) return {};
  const { title, intro } = helpTexts[await getRequestLocale()].pages[audience];
  return { title: `${title} — LiveTermin`, description: intro, alternates: { canonical: `/help/${audience}` } };
}

/** The arrow stands under the button and points up; near the bottom edge it stands above and points down. */
function Pointer({ spot: [left, top, width, height] }: { spot: Spot }) {
  const above = top + height > 82;
  // On wide buttons the arrow stands to the right, where it covers less text.
  const x = left + width * (width > 45 ? 0.8 : 0.5);
  return (
    <>
      <span className={styles.ring} style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} />
      <svg
        className={`${styles.arrow} ${above ? styles.arrowAbove : ""}`}
        style={{ left: `${x}%`, top: `${above ? top : top + height}%` }}
        viewBox="0 0 40 56"
        aria-hidden="true"
      >
        <path d="M20 3 L37 23 H27 V53 H13 V23 H3 Z" />
      </svg>
    </>
  );
}

/** Public step-by-step guide with screenshots, no sign-in needed: /help/business and /help/client. */
export default async function HelpPage({ params }: Props) {
  const { audience } = await params;
  if (!isAudience(audience)) notFound();
  const locale = await getRequestLocale();
  const text = helpTexts[locale];
  const messages = getMessages(locale);
  const homeSlug = audience === "business" ? await getSignedInHomeSlug() : null;

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      <div className={styles.topBar}>
        <BackLink href={homeSlug ? `/${homeSlug}/today` : "/"} label={homeSlug ? messages.home.openWorkspace : messages.notFoundPage.home} />
        <Preferences />
      </div>
      <div className={styles.body}>
        <h1 className={styles.title}>{text.pages[audience].title}</h1>
        <p className={styles.intro}>{text.pages[audience].intro}</p>

        {getGuide(audience, locale, messages).map((topic) => (
          <details key={topic.id} id={topic.id} name="guide" className={styles.topic}>
            <summary className={styles.summary}>
              <h2 className={styles.topicTitle}>{topic.title}</h2>
              <span className={styles.chevron}>
                <Icon name="chevronRight" size={18} />
              </span>
            </summary>
            <ol className={styles.steps}>
              {topic.steps.map((step, index) => (
                <li key={step.id} className={styles.step}>
                  <div className={styles.stepText}>
                    <span className={styles.stepNumber}>{text.stepLabel.replace("{n}", String(index + 1))}</span>
                    <p>{step.text}</p>
                  </div>
                  <div className={styles.picture}>
                    {/* The sentence above says the same, so the picture is decorative for screen readers. */}
                    <Image src={step.image} alt="" width={640} height={1149} loading="lazy" unoptimized />
                    <Pointer spot={step.spot} />
                  </div>
                </li>
              ))}
            </ol>
          </details>
        ))}

        {/* The way on: into the app, or back to the first screen. */}
        <div className={styles.exits}>
          <Link href={homeSlug ? `/${homeSlug}/today` : `/${audience}`} className={styles.exitPrimary}>
            {homeSlug ? messages.home.openWorkspace : audience === "business" ? messages.home.rowBusiness : messages.home.rowClient}
          </Link>
          <Link href="/" className={styles.exitSecondary}>
            {messages.notFoundPage.home}
          </Link>
        </div>

        <p className={styles.other}>
          <Link href={audience === "business" ? "/help/client" : "/help/business"}>{text.other[audience]}</Link>
        </p>
      </div>
      <PublicFooter />
    </main>
  );
}
