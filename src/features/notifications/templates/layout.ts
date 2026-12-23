import type { Locale } from "@/lib/i18n";
import { escapeHtml } from "./shared";

/** The provider named in the footer of every LiveTermin e-mail. */
export const PROVIDER_URL = "https://www.labrity.com";

export interface MailLayout {
  locale: Locale;
  subject: string;
  /** Shown by the mailbox next to the subject. */
  preview: string;
  heading: string;
  intro: string;
  /** The big box: a small line, a large one and an optional note. */
  highlight: { top: string; main: string; note?: string; struck?: boolean };
  rows: [string, string][];
  button: { label: string; url: string } | null;
  labels: { tagline: string; next: string; regards: string; by: string; privacy: string; auto: string };
  outro: string;
  /** Already escaped. */
  helpHtml: string;
  sender: string;
  baseUrl?: string;
}

export const mailLink = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:#3a66e0">${escapeHtml(label)}</a>`;

/** Same look as the sign-up and password e-mails (supabase/templates/build.py): change both together. */
export function renderMailLayout(m: MailLayout): string {
  const e = escapeHtml;
  const rowsHtml = m.rows
    .map(
      ([label, value]) =>
        `<tr><td valign="top" style="padding:8px 12px 8px 0;color:#6e6e6e;width:34%">${e(label)}</td><td valign="top" style="padding:8px 0;font-weight:600;color:#232838">${e(value)}</td></tr>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="${m.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(m.subject)}</title>
<style>@media(max-width:480px){.pad{padding-left:20px!important;padding-right:20px!important}h1{font-size:23px!important}}</style>
</head>
<body style="margin:0;padding:24px 12px;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${e(m.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e4e2de;border-radius:16px;overflow:hidden">
<tr><td class="pad" style="padding:30px 32px;border-bottom:1px solid #e4e2de">
<div style="font-size:22px;font-weight:600;color:#232838">LiveTermin</div>
<div style="margin-top:4px;font-size:13px;color:#6e6e6e">${e(m.labels.tagline)}</div></td></tr>
<tr><td class="pad" style="padding:36px 32px 4px">
<h1 style="margin:0 0 14px;font-size:27px;line-height:1.25;color:#232838">${e(m.heading)}</h1>
<p style="margin:0 0 26px;font-size:16px;line-height:1.6;color:#474d5e">${e(m.intro)}</p>
<div style="background:#f6f5f2;border-radius:12px;padding:22px;text-align:center">
<div style="font-size:16px;line-height:1.4;font-weight:600;color:${m.highlight.struck ? "#6e6e6e;text-decoration:line-through" : "#232838"}">${e(m.highlight.top)}</div>
<div style="margin-top:4px;font-size:36px;line-height:1.2;font-weight:700;color:${m.highlight.struck ? "#6e6e6e;text-decoration:line-through" : "#232838"}">${e(m.highlight.main)}</div>
${m.highlight.note ? `<div style="margin-top:6px;font-size:13px;color:#6e6e6e">${e(m.highlight.note)}</div>` : ""}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;font-size:15px;line-height:1.5">
${rowsHtml}
</table>
${m.button ? `<p style="margin:22px 0 0"><a href="${e(m.button.url)}" style="display:inline-block;background:#232838;color:#f6f5f2;text-decoration:none;padding:16px 34px;border-radius:10px;font-size:16px;font-weight:600">${e(m.button.label)}</a></p>` : ""}</td></tr>
<tr><td class="pad" style="padding:24px 32px 30px">
<div style="background:#f6f5f2;border-radius:12px;padding:18px 20px;font-size:14px;line-height:1.6;color:#474d5e"><b style="color:#232838">${e(m.labels.next)}</b> ${e(m.outro)}</div>
${m.helpHtml}
<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:#474d5e">${e(m.labels.regards)},<br><b style="color:#232838">${e(m.sender)}</b></p></td></tr>
<tr><td class="pad" style="padding:26px 32px 30px;background:#f6f5f2;border-top:1px solid #e4e2de;font-size:13px;line-height:1.8;color:#6e6e6e">
<b style="color:#232838">LiveTermin</b> — ${e(m.labels.by)} ${mailLink(PROVIDER_URL, "Labrity")}<br>
<a href="${PROVIDER_URL}" style="color:#232838">labrity.com</a>
${m.baseUrl ? `<br><a href="${e(m.baseUrl)}/impressum" style="color:#232838">Impressum</a> · <a href="${e(m.baseUrl)}/datenschutz" style="color:#232838">${e(m.labels.privacy)}</a>` : ""}
<br><span style="display:inline-block;margin-top:10px">${e(m.labels.auto)}</span>
</td></tr>
</table>
</body>
</html>`;
}
