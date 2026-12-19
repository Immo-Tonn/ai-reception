import Link from "next/link";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import type { Metadata } from "next";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { googleErrorFromParam, isGoogleLoginEnabled } from "@/lib/auth/googleLogin";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { BackLink } from "@/components/ui";
import { sanitizeClientRedirect } from "@/features/clientAccount/redirect";
import { SignupForm } from "./SignupForm";
import styles from "../client.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { client } = getMessages(await getRequestLocale());
  return { title: `${client.createAccountCta} — LiveTermin` };
}

export default async function ClientSignupPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[]; google?: string | string[] }>;
}) {
  const params = await searchParams;
  const redirect = sanitizeClientRedirect(params.redirect);
  const googleError = googleErrorFromParam(params.google);
  const locale = await getRequestLocale();
  const { client, common, authErrors, googleAuth } = getMessages(locale);

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      <div className={styles.topBar}>
        <BackLink href="/client" label={common.backToClientArea} />
        <Preferences />
      </div>
      <div className={styles.body}>
        <h1 className={styles.title}>{client.signupTitle}</h1>
        <p className={styles.subtitle}>{client.signupSubtitle}</p>
        {isGoogleLoginEnabled() ? (
          <GoogleButton
            intent="client"
            next={redirect}
            label={googleAuth.signUpWith}
            orLabel={googleAuth.or}
            errorText={googleError ? authErrors[googleError] : undefined}
          />
        ) : null}
        <SignupForm
          messages={client}
          errors={authErrors}
          passwordLabels={{ show: common.showPassword, hide: common.hidePassword }}
          redirect={redirect}
        />
        <p className={styles.promptRow}>
          {client.businessPrompt}{" "}
          <Link href="/business" className={styles.promptLink}>
            {client.businessLink}
          </Link>
        </p>
      </div>
      <PublicFooter />
    </main>
  );
}
