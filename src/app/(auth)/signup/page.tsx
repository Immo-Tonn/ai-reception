import type { Metadata } from "next";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import Link from "next/link";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { BackLink } from "@/components/ui";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { googleErrorFromParam, isGoogleLoginEnabled } from "@/lib/auth/googleLogin";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { SignupForm } from "./SignupForm";
import styles from "../login/page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { signup } = getMessages(await getRequestLocale());
  return { title: `${signup.title} — LiveTermin` };
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  const locale = await getRequestLocale();
  const { signup, common, authErrors, googleAuth } = getMessages(locale);
  const googleError = googleErrorFromParam((await searchParams).google);

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      <div className={styles.topBar}>
        <BackLink href="/business" label={common.backToBusiness} />
        <Preferences />
      </div>

      <div className={styles.body}>
        <section className={`${styles.brandPanel} ${styles.brandPanelCompact}`}>
          <span className={styles.logo}>LiveTermin</span>
          <div className={styles.brandContent}>
            <h1 className={styles.brandTitle}>{signup.brandTitle}</h1>
            <p className={styles.brandSubtitle}>{signup.brandSubtitle}</p>
          </div>
        </section>

        <section className={styles.formPanel}>
          <div className={styles.formCard}>
            <div className={styles.formHeader}>
              <span className={styles.businessBadge}>{signup.businessBadge}</span>
              <h2 className={styles.formTitle}>{signup.title}</h2>
              <p className={styles.formSubtitle}>{signup.subtitle}</p>
            </div>

            {isGoogleLoginEnabled() ? (
              <GoogleButton
                intent="owner"
                label={googleAuth.signUpWith}
                orLabel={googleAuth.or}
                errorText={googleError ? authErrors[googleError] : undefined}
              />
            ) : null}

            <SignupForm
              messages={signup}
              errors={authErrors}
              passwordLabels={{ show: common.showPassword, hide: common.hidePassword }}
            />

            <p className={styles.signupPrompt}>
              {signup.loginPrompt}{" "}
              <Link className={styles.signupLink} href="/login">
                {signup.loginLink}
              </Link>
            </p>

            <p className={styles.signupPrompt}>
              {signup.clientPrompt}{" "}
              <Link className={styles.signupLink} href="/client">
                {signup.clientLink}
              </Link>
            </p>
          </div>
        </section>
      </div>
      <PublicFooter />
    </main>
  );
}
