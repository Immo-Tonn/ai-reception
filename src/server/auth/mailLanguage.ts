import "server-only";
import { headers } from "next/headers";
import { getPublicBaseUrl } from "@/lib/config/publicBaseUrl";
import { getRequestLocale } from "@/lib/i18n/next";

/**
 * Tells the Supabase e-mail templates (supabase/templates) which language to
 * use. Two signals, both optional, so a failure here never blocks sign-up or
 * password reset (the template then falls back to German):
 *  - `redirectTo` — the language of the page the person is on right now;
 *  - `lang` — stored with the account at sign-up.
 *
 * The templates compare `redirectTo` with exactly `<Site URL>/?mail_lang=xx`,
 * and Supabase must have that address in its Redirect URLs.
 */
export interface MailLanguage {
  redirectTo?: string;
  lang?: string;
}

export async function getMailLanguage(): Promise<MailLanguage> {
  try {
    const lang = await getRequestLocale();
    const { baseUrl } = getPublicBaseUrl((await headers()).get("host"));
    return baseUrl ? { lang, redirectTo: `${baseUrl}/?mail_lang=${lang}` } : { lang };
  } catch {
    return {};
  }
}
