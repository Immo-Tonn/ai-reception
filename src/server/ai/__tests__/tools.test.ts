import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/server/auth/session";

const state = vi.hoisted(() => ({ appointments: [] as unknown[], clients: [] as unknown[] }));
vi.mock("@/server/services/appointments.service", () => ({ listAppointments: async () => state.appointments }));
vi.mock("@/server/services/clients.service", () => ({ listClients: async () => state.clients }));

import { createGetAppointmentsTool } from "../tools/getAppointments";
import { createSearchClientsTool } from "../tools/searchClients";
import { buildAssistantTools } from "../tools";

const session = (role: Session["role"]): Session => ({ userId: "u", workspaceId: "w", role });
const appt = (over: Record<string, unknown>) => ({
  id: "a", client: "Anna Müller", service: "Cut", staff: "Eva", date: "2026-12-03", time: "10:00", durationMinutes: 30,
  status: "confirmed", visibility: "normal", masked: false, price: 55, currency: "EUR", notes: "private note", financialBucket: "main", ...over,
});

beforeEach(() => {
  state.appointments = [];
  state.clients = [];
});

describe("getAppointments tool", () => {
  it("returns whitelisted fields only (the appointment id is opaque, needed to move or cancel) — no price, notes or financial data", async () => {
    state.appointments = [appt({})];
    const out = (await createGetAppointmentsTool(session("owner")).execute({ from: "2026-12-03" })) as { appointments: Record<string, unknown>[] };
    expect(Object.keys(out.appointments[0]).sort()).toEqual(["client", "date", "durationMinutes", "id", "service", "staff", "status", "time"]);
  });

  it("shows private / owner-only / custom and masked appointments as busy time, even to the owner", async () => {
    state.appointments = [
      appt({ id: "1", visibility: "private" }),
      appt({ id: "2", visibility: "ownerOnly", time: "11:00" }),
      appt({ id: "3", visibility: "custom", time: "12:00" }),
      { id: "4", date: "2026-12-03", time: "13:00", durationMinutes: 30, staff: "Eva", status: "confirmed", visibility: "normal", masked: true },
    ];
    const out = (await createGetAppointmentsTool(session("owner")).execute({ from: "2026-12-03" })) as { appointments: Record<string, unknown>[] };
    expect(out.appointments).toHaveLength(4);
    for (const a of out.appointments) {
      expect(a).toEqual({ date: "2026-12-03", time: expect.any(String), durationMinutes: 30, staff: "Eva", busy: true });
    }
    expect(JSON.stringify(out)).not.toContain("Anna");
  });

  it("filters by range, hides cancelled ones, caps the result and the span", async () => {
    state.appointments = [
      appt({ id: "1", date: "2026-12-02" }),
      appt({ id: "2", status: "cancelled" }),
      ...Array.from({ length: 60 }, (_, i) => appt({ id: `m${i}`, time: `${String(8 + Math.floor(i / 6)).padStart(2, "0")}:${String((i % 6) * 10).padStart(2, "0")}` })),
    ];
    const tool = createGetAppointmentsTool(session("owner"));
    const out = (await tool.execute({ from: "2026-12-03" })) as { appointments: unknown[]; total: number; truncated: boolean };
    expect(out.total).toBe(60);
    expect(out.appointments).toHaveLength(50);
    expect(out.truncated).toBe(true);
    expect(await tool.execute({ from: "2026-12-03", to: "2027-03-03" })).toMatchObject({ error: "invalid_date_range" });
  });

  it("is refused for a role without appointments.view", async () => {
    await expect(createGetAppointmentsTool(session("accountant")).execute({ from: "2026-12-03" })).rejects.toThrow();
  });
});

describe("searchClients tool", () => {
  const client = (over: Record<string, unknown>) => ({
    id: "c", name: "Anna Müller", email: "anna@t.invalid", phone: "+49 30 123456", tags: ["vip"], lastVisit: "2026-11-01",
    upcoming: [{ date: "2026-12-05", time: "10:00", service: "Cut" }], history: [{ date: "2026-11-01", service: "Cut", price: 55 }],
    notes: "secret", customFields: [{ label: "x", value: "y" }], ...over,
  });

  it("finds by name, e-mail or phone; no notes, history, prices or custom fields", async () => {
    state.clients = [client({})];
    const tool = createSearchClientsTool(session("staff"));
    for (const query of ["anna", "T.INVALID", "30 1234"]) {
      const out = (await tool.execute({ query })) as { clients: Record<string, unknown>[] };
      expect(out.clients).toHaveLength(1);
      expect(Object.keys(out.clients[0]).sort()).toEqual(["email", "lastVisit", "name", "phone", "tags", "upcoming"]);
    }
    expect(JSON.stringify(await tool.execute({ query: "anna" }))).not.toMatch(/secret|55|history/);
  });

  it("never returns archived or anonymised clients and returns at most 10", async () => {
    state.clients = [
      client({ id: "1", archivedAt: "2026-01-01" }),
      client({ id: "2", anonymizedAt: "2026-01-01" }),
      ...Array.from({ length: 15 }, (_, i) => client({ id: `m${i}`, name: `Max ${i}`, email: `max${i}@t.invalid` })),
    ];
    const out = (await createSearchClientsTool(session("owner")).execute({ query: "max" })) as { clients: unknown[]; truncated: boolean };
    expect(out.clients).toHaveLength(10);
    expect(out.truncated).toBe(true);
    expect(((await createSearchClientsTool(session("owner")).execute({ query: "müller" })) as { clients: unknown[] }).clients).toHaveLength(0);
  });

  it("rejects a too short query", async () => {
    await expect(createSearchClientsTool(session("owner")).execute({ query: "a" })).rejects.toThrow();
  });
});

describe("tool set per role", () => {
  it("offers only what the role may use", () => {
    expect(buildAssistantTools(session("owner")).map((t) => t.name).sort()).toEqual(["findAvailableSlots", "getAppointments", "searchClients"]);
    expect(buildAssistantTools(session("accountant"))).toEqual([]);
  });
});
