import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

it("browser modules build and use their schemas without probing eval", async () => {
  const probe = vi.fn();
  vi.stubGlobal("window", {});
  vi.stubGlobal("Function", probe);

  const { createTimeOffSchema } = await import("@/server/validation/scheduling.schema");
  await import("@/server/validation/businessProfile.schema");
  await import("@/features/publicBooking/detailsValidation");
  createTimeOffSchema.safeParse({});

  expect((await import("zod")).config().jitless).toBe(true);
  expect(probe).not.toHaveBeenCalled();
});

it("every zod module imported by the browser turns the probe off first", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of [
    "src/server/validation/scheduling.schema.ts",
    "src/server/validation/businessProfile.schema.ts",
    "src/features/publicBooking/detailsValidation.ts",
  ]) {
    expect(readFileSync(file, "utf8")).toMatch(/^import "@\/lib\/config\/zodJitless";/);
  }
});
