import Link from "next/link";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import { HelpLink } from "@/components/layout/HelpLink/HelpLink";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { Icon } from "@/components/ui";
import { getSignedInHomeSlug } from "@/server/auth/signedInHome";
import styles from "./page.module.css";

/**
 * The neutral first screen — deliberately says nothing business-specific
 * or client-specific. ServiceOS is one platform connecting a service
 * business with the people who book its services; this screen just
 * offers the two doors in, each with its own message living one level
 * down (`/business`, `/client`) — not two competing sales pitches on the
 * same screen (§ root must stay neutral, no two-card role selector).
 */
export default async function Home() {
  const locale = await getRequestLocale();
  const { home, nav } = getMessages(locale);
  const homeSlug = await getSignedInHomeSlug();

  return (
    <main className={styles.hero}>
      <MeshBackground />
      <div className={styles.topBar}>
        <Preferences />
      </div>

      <div className={styles.content}>
        <span className={styles.eyebrow}>{home.eyebrow}</span>
        <h1 className={styles.title}>{home.title}</h1>
        <p className={styles.subtitle}>{home.subtitle}</p>

        <div className={styles.actionList}>
          {/* Two doors, always the same: a signed-in owner goes straight into the workspace. */}
          <Link href={homeSlug ? `/${homeSlug}/today` : "/business"} className={styles.actionRow}>
            <span className={styles.actionLabel}>{home.rowBusiness}</span>
            <span className={styles.actionArrow} aria-hidden="true">
              <Icon name="arrowRight" size={12} strokeWidth={1.8} />
            </span>
          </Link>
          <Link href="/client" className={styles.actionRow}>
            <span className={styles.actionLabel}>{home.rowClient}</span>
            <span className={styles.actionArrow} aria-hidden="true">
              <Icon name="arrowRight" size={12} strokeWidth={1.8} />
            </span>
          </Link>
        </div>

        <div className={styles.help}>
          <HelpLink href="/help" label={nav.howToUse} hint={home.helpHint} />
        </div>
      </div>
      <PublicFooter />
    </main>
  );
}
