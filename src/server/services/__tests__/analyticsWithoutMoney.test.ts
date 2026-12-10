import { describe, expect, it } from "vitest";
import type { AnalyticsOverview } from "@/features/analytics/overview";
import { withoutMoney } from "../analytics.service";

const overview: AnalyticsOverview = {
  range: { from: "2026-11-01", to: "2026-11-30", timezone: "Europe/Berlin" },
  permissions: { appointments: true, clients: true, finance: true, privateBucket: true },
  appointments: { total: 12, byStatus: { done: 10, cancelled: 2 }, services: [], staff: [] },
  newClients: 3,
  work: {
    leads: [{ stage: "new", count: 2 }],
    quotes: [{ status: "sent", currency: "EUR", count: 1, minor: 49_900 }],
    jobs: [{ status: "done", currency: "EUR", count: 2, minor: 120_000 }],
    projects: [{ status: "active", count: 1 }],
  },
  finance: {
    revenue: [{ currency: "EUR", bucket: "main", minor: 250_000 }],
    invoices: [{ status: "paid", currency: "EUR", count: 4, minor: 250_000 }],
    outstanding: [{ currency: "EUR", minor: 30_000 }],
  },
} as unknown as AnalyticsOverview;

describe("withoutMoney (finance module switched off)", () => {
  const result = withoutMoney(overview);

  it("drops the whole finance section and the finance permissions", () => {
    expect(result.finance).toBeUndefined();
    expect(result.permissions.finance).toBe(false);
    expect(result.permissions.privateBucket).toBe(false);
  });

  it("keeps counts but zeroes every work amount", () => {
    expect(result.work?.quotes).toEqual([{ status: "sent", currency: "EUR", count: 1, minor: 0 }]);
    expect(result.work?.jobs).toEqual([{ status: "done", currency: "EUR", count: 2, minor: 0 }]);
    expect(result.work?.leads).toEqual(overview.work?.leads);
    expect(result.appointments?.total).toBe(12);
    expect(result.newClients).toBe(3);
  });

  it("leaves no money anywhere in the serialized payload", () => {
    const json = JSON.stringify(result);
    for (const amount of ["49900", "120000", "250000", "30000"]) expect(json).not.toContain(amount);
  });
});
