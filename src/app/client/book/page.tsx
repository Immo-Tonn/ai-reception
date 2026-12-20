import Link from "next/link";
import { MeshBackground } from "@/components/layout/MeshBackground/MeshBackground";
import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n/next";
import { Preferences } from "@/components/layout/Preferences/Preferences";
import { PublicFooter } from "@/components/layout/PublicFooter/PublicFooter";
import { BackLink } from "@/components/ui";
import { ClientNav } from "@/components/layout/ClientNav/ClientNav";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentUserSafe } from "@/server/auth/supabaseBusinessAuth";
import { demoWorkspaces } from "@/features/workspace/registry";
import { loadDiscoverableBusinesses } from "@/server/booking/discovery.service";
import { getPublicBookingDeps } from "@/server/booking/deps";
import { listMyBookings } from "@/server/clientAccount/clientAccount.service";
import styles from "../client.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { client } = getMessages(await getRequestLocale());
  return { title: `${client.bookAppointmentCta} — LiveTermin` };
}

/**
 * Generic demo/discovery entry — NOT how a real client normally arrives
 * (that's always `/book/[workspaceSlug]` directly: a website button, an
 * embedded widget, an Instagram/QR/Google Business link, all of which
 * already know the business). This screen exists only because a local
 * demo has no such external link to click — picking a business here is
 * just a shortcut into the same `/book/[workspaceSlug]`, not a second
 * booking engine. Reached from the Client intro's "Book a service"
 * action (`/client`), not from root — the neutral root never shows this
 * picker directly (§ discovery lives one level under the intro).
 */
export default async function ClientDiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  // Demo businesses are developer/demo material: shown only on an explicit
  // `?demo=1` entry, never mixed into the normal client flow. Real discovery
  // (businesses that opted in to a public listing) needs a publication flag
  // that does not exist yet, so the normal view lists nothing.
  const showDemo = (await searchParams).demo === "1";
  // Real directory and demo list are exclusive: demo never touches Supabase.
  const real = showDemo ? [] : await loadDiscoverableBusinesses();
  const locale = await getRequestLocale();
  const { client, common } = getMessages(locale);
  // Signed-in clients get the shared client navigation (Book / My bookings / Sign out);
  // visitors keep the plain back link. Never throws for anonymous visitors.
  const user = !showDemo && isSupabaseConfigured() ? await getCurrentUserSafe() : null;
  const signedIn = user !== null;
  // "My businesses": where this client already booked (most recent first, each once). Best effort.
  const myBusinesses: { slug: string; name: string }[] = [];
  if (user) {
    try {
      const bookings = await listMyBookings(getPublicBookingDeps(), user.id);
      for (const b of [...bookings].sort((x, y) => y.startsAt.localeCompare(x.startsAt))) {
        if (!myBusinesses.some((m) => m.slug === b.workspaceSlug)) myBusinesses.push({ slug: b.workspaceSlug, name: b.businessName });
      }
    } catch {
      // the directory below still works
    }
  }

  return (
    <main className={styles.screen}>
      <MeshBackground fixed />
      {signedIn ? (
        <ClientNav client={client} active="book" />
      ) : (
        <div className={styles.topBar}>
          <BackLink href="/client" label={common.back} />
          <Preferences />
        </div>
      )}
      <div className={styles.body}>
        <h1 className={styles.title}>{client.entryTitle}</h1>
        <p className={styles.subtitle}>{showDemo ? client.entrySubtitle : client.entrySubtitleReal}</p>

        {myBusinesses.length > 0 ? (
          <section className={styles.myBusinesses} aria-labelledby="my-businesses">
            <h2 id="my-businesses" className={styles.sectionLabel}>
              {client.myBusinessesTitle}
            </h2>
            <div className={styles.businessList} role="list">
              {myBusinesses.map((b) => (
                <Link key={b.slug} href={`/book/${b.slug}?from=client`} className={styles.businessCard} role="listitem">
                  <span className={styles.businessInitial} aria-hidden="true">
                    {[...b.name][0]?.toUpperCase()}
                  </span>
                  <span className={styles.businessBody}>
                    <span className={styles.businessName}>{b.name}</span>
                  </span>
                  <span className={styles.businessCta}>
                    {client.bookAgain} <span aria-hidden="true">→</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {!showDemo && real.length === 0 && myBusinesses.length === 0 ? (
          <div className={styles.emptyDirectory} role="status">
            <p className={styles.noticeTitle}>{client.discoveryEmptyTitle}</p>
            <p className={styles.noticeText}>{client.discoveryEmptyBody}</p>
          </div>
        ) : null}

        <div className={styles.businessList} role="list">
          {real.map((b) => (
            <Link key={b.slug} href={`/book/${b.slug}?from=client`} className={styles.businessCard} role="listitem">
              <span className={styles.businessInitial} aria-hidden="true">
                {[...b.name][0]?.toUpperCase()}
              </span>
              <span className={styles.businessBody}>
                <span className={styles.businessName}>{b.name}</span>
                {b.city || b.country ? (
                  <span className={styles.businessMeta}>{[b.city, b.country].filter(Boolean).join(", ")}</span>
                ) : null}
                {b.description ? <span className={styles.businessDescription}>{b.description}</span> : null}
              </span>
              <span className={styles.businessCta}>
                {client.entryCta} <span aria-hidden="true">→</span>
              </span>
            </Link>
          ))}
          {(showDemo ? demoWorkspaces : []).map((workspace) => (
            <Link key={workspace.slug} href={`/book/${workspace.slug}?from=client`} className={styles.businessCard}>
              <span className={styles.businessInitial} aria-hidden="true">
                {[...workspace.name][0]?.toUpperCase()}
              </span>
              <span className={styles.businessBody}>
                <span className={styles.businessName}>{workspace.name}</span>
                <br />
                <span className={styles.businessTagline}>
                  {workspace.clientDescription?.[locale] ?? workspace.tagline}
                </span>
              </span>
              <span className={styles.businessCta}>{client.entryCta}</span>
            </Link>
          ))}
        </div>

        {!showDemo && real.length > 0 ? <p className={styles.directoryHint}>{client.discoveryDirectHint}</p> : null}
        {showDemo ? <p className={styles.demoNote}>{client.demoDataNote}</p> : null}
      </div>
      <PublicFooter />
    </main>
  );
}
