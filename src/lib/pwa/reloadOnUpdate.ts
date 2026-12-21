/**
 * Reloads once when a NEW service worker version replaces the one that served this page.
 * On a first visit nothing controls the page yet: the freshly installed worker claiming it is
 * not an update, and a reload would wipe a form the visitor has already started to fill in.
 */
export function reloadOnUpdate(
  container: Pick<ServiceWorkerContainer, "controller" | "addEventListener">,
  reload: () => void,
): void {
  if (!container.controller) return;
  container.addEventListener("controllerchange", reload, { once: true });
}
