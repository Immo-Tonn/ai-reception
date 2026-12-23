import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalRepository } from "../createLocalRepository";
import { shiftDemoDates } from "../demoDates";

const seed = [{ id: "a", date: "2026-09-22", history: [{ date: "2026-09-08" }], at: "2026-09-21T17:40:00", note: "Call 2026-09-22 again" }];

describe("demo dates", () => {
  it("moves dates and timestamps together, keeps times and free text", () => {
    expect(shiftDemoDates(seed, "2027-01-01")).toEqual([
      { id: "a", date: "2027-01-01", history: [{ date: "2026-12-18" }], at: "2026-12-31T17:40:00", note: "Call 2026-09-22 again" },
    ]);
  });
});

describe("demo storage", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    store.clear();
  });

  it("is fresh every day and keeps what the visitor added", async () => {
    vi.setSystemTime(new Date(2027, 0, 1, 12));
    const repo = createLocalRepository("k", [{ id: "a", date: "2026-09-22" }]);
    expect((await repo.list())[0].date).toBe("2027-01-01");
    await repo.create({ id: "mine", date: "2027-01-05" });
    await repo.update("a", { date: "2027-01-03" });
    expect((await repo.get("a"))?.date).toBe("2027-01-03"); // same day: changes stay

    vi.setSystemTime(new Date(2027, 0, 2, 12));
    expect(await repo.list()).toEqual([{ id: "a", date: "2027-01-02" }, { id: "mine", date: "2027-01-05" }]);
  });

  it("refreshes data stored before this change", async () => {
    vi.setSystemTime(new Date(2027, 0, 1, 12));
    store.set("k", JSON.stringify([{ id: "a", date: "2026-09-22" }]));
    expect((await createLocalRepository("k", [{ id: "a", date: "2026-09-22" }]).list())[0].date).toBe("2027-01-01");
  });

  it("never touches storage of a repository without demo data", async () => {
    store.set("real", JSON.stringify([{ id: "x" }]));
    expect(await createLocalRepository("real", [] as { id: string }[]).list()).toEqual([{ id: "x" }]);
    expect(store.has("real:day")).toBe(false);
  });
});
