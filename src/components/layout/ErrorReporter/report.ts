let sent = 0;

/** Tells the server that something broke on this page. At most 3 per tab; never throws. */
export function reportBrowserError(error: unknown): void {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : typeof error === "string" ? error : "";
  if (!message || sent >= 3) return;
  sent += 1;
  void fetch("/api/error-report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, page: window.location.pathname }),
    keepalive: true,
  }).catch(() => {});
}
