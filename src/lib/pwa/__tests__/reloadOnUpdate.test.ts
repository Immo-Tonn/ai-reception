import { describe, expect, it, vi } from "vitest";
import { reloadOnUpdate } from "../reloadOnUpdate";

function container(controller: object | null) {
  return Object.assign(new EventTarget(), { controller }) as unknown as ServiceWorkerContainer;
}

describe("reloadOnUpdate", () => {
  it("does not reload on a first visit, when the new worker merely claims the page", () => {
    const sw = container(null);
    const reload = vi.fn();
    reloadOnUpdate(sw, reload);
    sw.dispatchEvent(new Event("controllerchange"));
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads once when a new version replaces the running one", () => {
    const sw = container({});
    const reload = vi.fn();
    reloadOnUpdate(sw, reload);
    sw.dispatchEvent(new Event("controllerchange"));
    sw.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
