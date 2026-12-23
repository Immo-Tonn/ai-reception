import Link from "next/link";
import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { BackLink } from "@/components/ui";
import { isFeatureEnabled } from "@/lib/config/features";
import { getSignedInHomeSlug } from "@/server/auth/signedInHome";
import { helpTexts } from "@/content/help/texts";
import styles from "../client/client.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { common } = getMessages(await getRequestLocale());
  return { title: common.backToBusiness };
}

/**
 * Business intro — reached from the neutral root's "Manage a business"
 * action. Carries the message that used to sit directly on `/` (§ root
 * must stay neutral; this is where the business-specific pitch actually
 * belongs). Shares its screen chrome with the Client intro via
 * `client.module.css` (same `.screen`/`.introBody`/intro-button classes)
 * rather than duplicating the CSS.
 */
export default async function BusinessIntroPage() {
  const locale = await getRequestLocale();
  const { business, home } = getMessages(locale);
  const homeSlug = await getSignedInHomeSlug();

  return (
    <main className={styles.heroScreen}>
      <div className={styles.heroMeshLayerC} aria-hidden="true" />
      <div className={styles.topBar}>
        <BackLink href="/" label={business.backToHome} />
        <Preferences />
      </div>

      <div className={`${styles.introBody} ${styles.introBodyWide}`}>
        <h1 className={styles.introTitle}>{business.title}</h1>
        <p className={styles.introSubtitle}>{isFeatureEnabled("ai") ? business.subtitleAi : business.subtitle}</p>

        {homeSlug ? (
          <Link href={`/${homeSlug}/today`} className={styles.introPrimaryButton}>
            {home.openWorkspace}
          </Link>
        ) : (
          <>
            <Link href="/signup" className={styles.introPrimaryButton}>
              {business.ctaSignup}
            </Link>
            <Link href="/login" className={styles.introSecondaryButton}>
              {business.ctaLogin}
            </Link>
          </>
        )}

        <p className={styles.promptRow}>
          <Link href="/help/business" className={styles.promptLink}>
            {helpTexts[locale].link}
          </Link>
        </p>

        <p className={styles.promptRow}>
          {business.clientPrompt}{" "}
          <Link href="/client" className={styles.promptLink}>
            {business.clientLink}
          </Link>
        </p>
      </div>
      <PublicFooter />
    </main>
  );
}
