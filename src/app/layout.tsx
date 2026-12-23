import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { getRequestLocale } from "@/lib/i18n/next";
import { getMessages, localeMeta } from "@/lib/i18n";
import { ErrorReporter } from "@/components/layout/ErrorReporter/ErrorReporter";
import { pickClientMessages } from "@/lib/i18n/clientMessages";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import { getRequestTheme } from "@/lib/theme/next";
import { ServiceWorkerRegistration } from "@/components/layout/ServiceWorkerRegistration";
import { EnvironmentBadge } from "@/components/layout/EnvironmentBadge/EnvironmentBadge";
import { DevHostWarning } from "@/components/layout/DevHostWarning/DevHostWarning";
import { getPublicBaseUrl } from "@/lib/config/publicBaseUrl";
import { isStagingEnv } from "@/lib/config/appEnv";
import { headers } from "next/headers";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get("host");
  const { baseUrl } = getPublicBaseUrl(host);
  const locale = await getRequestLocale();
  const { meta } = getMessages(locale);
  return {
    title: meta.title,
    description: meta.description,
    openGraph: { type: "website", siteName: "LiveTermin", title: meta.title, description: meta.description, locale },
    twitter: { card: "summary_large_image", title: meta.title, description: meta.description },
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "LiveTermin",
    },
    icons: {
      icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    // Absolute canonical/OG URLs derive from the single public-URL source
    // (NEXT_PUBLIC_APP_URL > Vercel URLs > local request host); omitted when unknown.
    ...(baseUrl ? { metadataBase: new URL(baseUrl) } : {}),
    // Staging/test sites must never be indexed (also sent as an X-Robots-Tag header).
    ...(isStagingEnv() ? { robots: { index: false, follow: false } } : {}),
  };
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await getRequestTheme();
  const light = "#f6f5f2";
  const dark = "#12141c";
  return {
  width: "device-width",
  initialScale: 1,
  // Lets the app draw under the iOS notch/home-indicator so our own
  // env(safe-area-inset-*) padding (already used throughout the app
  // shell) can reserve the right space in standalone mode (§4).
  viewportFit: "cover",
  themeColor:
    theme === "system"
      ? [
          { media: "(prefers-color-scheme: light)", color: light },
          { media: "(prefers-color-scheme: dark)", color: dark },
        ]
      : theme === "dark"
        ? dark
        : light,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getRequestLocale();
  const { dir } = localeMeta[locale];
  const theme = await getRequestTheme();
  // "system" stays unset so the CSS `prefers-color-scheme` branch decides —
  // only an explicit light/dark choice is forced via the attribute, so
  // there is no client-side theme flip and therefore no flash.
  const dataTheme = theme === "system" ? undefined : theme;

  // suppressHydrationWarning on <html>: Google Chrome for iOS adds `__gcrremoteframetoken` to it
  // (and `__gcruniqueid` to forms/inputs) BEFORE React hydrates. It silences attribute differences
  // on this one element only — children and text mismatches (real bugs) still warn.
  return (
    <html lang={locale} dir={dir} data-theme={dataTheme} className={inter.variable} suppressHydrationWarning>
      <body>
        <I18nProvider locale={locale} messages={pickClientMessages(getMessages(locale))}>{children}</I18nProvider>
        <ErrorReporter />
        <ServiceWorkerRegistration />
        <EnvironmentBadge />
        <DevHostWarning />
      </body>
    </html>
  );
}
