/**
 * Where Tab must go inside a modal with `count` focusable items; `null` = let the browser move.
 * `index` is the focused item (-1 = none of them), `inside` = focus is on some other element
 * within the modal, e.g. a panel with tabindex="-1". `-1` = nothing to focus but the modal itself.
 */
export function tabTarget(index: number, count: number, backwards: boolean, inside: boolean): number | null {
  if (count === 0) return -1;
  if (index === -1 && inside) return null;
  if (backwards) return index <= 0 ? count - 1 : null;
  return index === -1 || index === count - 1 ? 0 : null;
}
