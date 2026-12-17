/**
 * Content-Security-Policy, built at build time for next.config.ts.
 *
 * No nonces: Next needs inline scripts, and a nonce would force every page to
 * render per request. So `'unsafe-inline'` stays, and the protection comes from
 * allowing nothing but this origin: no third-party scripts, plugins, frames,
 * form targets or data destinations.
 */
export interface CspOptions {
  /** `*` only for the booking embed, which other sites iframe on purpose. */
  frameAncestors: "'self'" | "*";
  /** `next dev` needs eval and a websocket for hot reload. */
  dev?: boolean;
  supabaseUrl?: string;
}

/** Where a plain (no-JavaScript) form submit may end up after the server redirects it. */
const FORM_TARGETS = ["https://accounts.google.com", "https://checkout.stripe.com", "https://billing.stripe.com"];

function origin(url: string | undefined): string[] {
  try {
    return url ? [new URL(url).origin] : [];
  } catch {
    return [];
  }
}

export function buildCsp({ frameAncestors, dev = false, supabaseUrl }: CspOptions): string {
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...(dev ? ["ws:", "wss:"] : [])]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'", ...origin(supabaseUrl), ...FORM_TARGETS]],
    ["frame-ancestors", [frameAncestors]],
    ["report-uri", ["/api/error-report"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}
