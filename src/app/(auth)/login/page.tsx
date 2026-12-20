import type { Metadata } from "next";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import Link from "next/link";
import { BackLink } from "@/components/ui";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { googleErrorFromParam, isGoogleLoginEnabled } from "@/lib/auth/googleLogin";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { LoginForm } from "./LoginForm";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { login } = getMessages(await getRequestLocale());
  return { title: `${login.submit} — LiveTermin` };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; google?: string | string[] }>;
}) {
  const { reset, google } = await searchParams;
  const locale = await getRequestLocale();
  const { login, common, authErrors, googleAuth } = getMessages(locale);
  const googleError = googleErrorFromParam(google);

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      <div className={styles.topBar}>
        <BackLink href="/business" label={common.backToBusiness} />
        <Preferences />
      </div>

      <div className={styles.body}>
        <section className={styles.brandPanel}>
          <span className={styles.logo}>LiveTermin</span>
          <div className={styles.brandContent}>
            <h1 className={styles.brandTitle}>{login.brandTitle}</h1>
            <p className={styles.brandSubtitle}>{login.brandSubtitle}</p>
          </div>
        </section>

        <section className={styles.formPanel}>
          <div className={styles.formCard}>
            <div className={styles.formHeader}>
              <h2 className={styles.formTitle}>{login.title}</h2>
              <p className={styles.formSubtitle}>{login.subtitle}</p>
            </div>

            {reset === "done" ? (
              <p className={styles.formError} role="status">
                {login.passwordResetDone}
              </p>
            ) : null}

            {isGoogleLoginEnabled() ? (
              <GoogleButton
                intent="owner"
                label={googleAuth.continueWith}
                orLabel={googleAuth.or}
                errorText={googleError ? authErrors[googleError] : undefined}
              />
            ) : null}

            <LoginForm
              messages={login}
              errors={authErrors}
              passwordLabels={{ show: common.showPassword, hide: common.hidePassword }}
            />

            <p className={styles.signupPrompt}>
              <Link className={styles.signupLink} href="/forgot-password">
                {login.forgotPassword}
              </Link>
            </p>

            <p className={styles.signupPrompt}>
              {login.signupPrompt}{" "}
              <Link className={styles.signupLink} href="/signup">
                {login.signupLink}
              </Link>
            </p>

            <p className={styles.signupPrompt}>
              {login.clientPrompt}{" "}
              <Link className={styles.signupLink} href="/client">
                {login.clientLink}
              </Link>
            </p>
          </div>
        </section>
      </div>
      <PublicFooter />
    </main>
  );
}
