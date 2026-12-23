import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/server/auth/session";
import type { RateLimiter } from "@/server/ratelimit";
import { PermissionDeniedError } from "@/server/permissions/roles";
import { BusinessRuleError } from "@/server/services/businessRuleError";

const state = vi.hoisted(() => ({
  clients: [] as Record<string, unknown>[],
  services: [] as Record<string, unknown>[],
  staff: [] as Record<string, unknown>[],
  appointment: undefined as Record<string, unknown> | undefined,
  slots: [] as { staffId: string; time: string; resourceId: string | null }[],
  calls: [] as { fn: string; args: unknown[] }[],
  failWith: undefined as Error | undefined,
}));

vi.mock("@/server/services/clients.service", () => ({
  listClients: async () => state.clients,
  getClient: async (_s: unknown, id: string) => state.clients.find((c) => c.id === id),
}));
vi.mock("@/server/services/appointments.service", () => ({
  getAppointment: async () => state.appointment,
  createAppointment: async (...args: unknown[]) => {
    state.calls.push({ fn: "create", args });
    if (state.failWith) throw state.failWith;
    return {};
  },
  moveAppointment: async (...args: unknown[]) => {
    state.calls.push({ fn: "move", args });
    if (state.failWith) throw state.failWith;
    return {};
  },
  cancelAppointment: async (...args: unknown[]) => {
    state.calls.push({ fn: "cancel", args });
    if (state.failWith) throw state.failWith;
    return {};
  },
}));
vi.mock("@/server/repository/registry", () => ({
  getServerServicesRepository: () => ({ list: async () => state.services }),
  getServerStaffRepository: () => ({ list: async () => state.staff }),
  getServerResourcesRepository: () => ({ list: async () => [] }),
}));
vi.mock("../tools/findAvailableSlots", () => ({
  computeDaySlots: async () => ({ slots: state.slots }),
  createFindAvailableSlotsTool: () => ({ name: "findAvailableSlots" }),
}));

import { MAX_OPEN_PROPOSALS, proposeCancelAppointment, proposeCreateAppointment, proposeMoveAppointment } from "../actions/propose";
import { resolveAiAction } from "../actions/resolve";
import type { AiActionStore, PendingActionRow } from "../actions/store";
import { buildAssistantTools } from "../tools";
import { buildSystemPrompt } from "../systemPrompt";

const session = (role: Session["role"] = "owner"): Session => ({ userId: "u1", workspaceId: "11111111-1111-4111-8111-111111111111", role });

interface Row extends PendingActionRow {
  userId: string;
  workspaceId: string;
  status: "pending" | "confirmed" | "rejected" | "failed";
}
function memoryStore() {
  const rows: Row[] = [];
  const store: AiActionStore = {
    async countOpen(w, u) {
      return rows.filter((r) => r.workspaceId === w && r.userId === u && r.status === "pending").length;
    },
    async create({ workspaceId, userId, kind, params }) {
      const id = `00000000-0000-4000-8000-${String(rows.length + 1).padStart(12, "0")}`;
      rows.push({ id, kind, params, expiresAt: "2099-01-01T00:00:00Z", userId, workspaceId, status: "pending" });
      return { id, expiresAt: "2099-01-01T00:00:00Z" };
    },
    async claim(id, w, u, to) {
      const row = rows.find((r) => r.id === id && r.workspaceId === w && r.userId === u && r.status === "pending");
      if (!row) return null;
      row.status = to;
      return row;
    },
    async markFailed(id) {
      const row = rows.find((r) => r.id === id);
      if (row) row.status = "failed";
    },
  };
  return { store, rows };
}
const open: RateLimiter = { hit: async () => ({ allowed: true, remaining: 5, retryAfterSeconds: 0 }) };
const deps = (store: AiActionStore) => ({ featureEnabled: true, store, limiter: open });

beforeEach(() => {
  state.clients = [{ id: "c1", name: "Anna Müller" }];
  state.services = [{ id: "s1", name: "Cut", active: true, durationMinutes: 30, price: 55, currency: "EUR" }];
  state.staff = [{ id: "t1", name: "Eva", active: true }];
  state.appointment = { id: "a1", masked: false, visibility: "normal", status: "confirmed", client: "Anna Müller", service: "Cut", serviceId: "s1", staff: "Eva", staffId: "t1", date: "2026-12-03", time: "10:00" };
  state.slots = [{ staffId: "t1", time: "11:00", resourceId: null }];
  state.calls = [];
  state.failWith = undefined;
});

describe("proposals — nothing is changed, only stored", () => {
  it("a booking proposal stores references only (no names, no prices) and returns a card", async () => {
    const { store, rows } = memoryStore();
    const result = await proposeCreateAppointment(session(), store, { clientName: " anna müller ", serviceId: "s1", staffName: "eva", date: "2026-12-03", time: "11:00" });
    expect(result).toMatchObject({ proposed: true, card: { kind: "create_appointment", client: "Anna Müller", service: "Cut", staff: "Eva", date: "2026-12-03", time: "11:00" } });
    expect(rows[0].params).toEqual({ clientId: "c1", serviceId: "s1", staffId: "t1", resourceId: null, date: "2026-12-03", time: "11:00" });
    expect(JSON.stringify(rows[0].params)).not.toMatch(/Anna|55|EUR/);
    expect(state.calls).toEqual([]); // the calendar was not touched
  });

  it("refuses an unknown or ambiguous client, an unknown service or person, and a time that is not free", async () => {
    const { store, rows } = memoryStore();
    const base = { clientName: "Anna Müller", serviceId: "s1", staffName: "Eva", date: "2026-12-03", time: "11:00" };
    expect(await proposeCreateAppointment(session(), store, { ...base, clientName: "Nobody" })).toMatchObject({ proposed: false, error: "client_not_found" });
    state.clients.push({ id: "c2", name: "anna müller" });
    expect(await proposeCreateAppointment(session(), store, base)).toMatchObject({ proposed: false, error: "client_ambiguous" });
    state.clients.pop();
    expect(await proposeCreateAppointment(session(), store, { ...base, serviceId: "nope" })).toMatchObject({ error: "service_not_found" });
    expect(await proposeCreateAppointment(session(), store, { ...base, staffName: "Zed" })).toMatchObject({ error: "staff_not_found", hint: ["Eva"] });
    expect(await proposeCreateAppointment(session(), store, { ...base, time: "12:00" })).toMatchObject({ error: "slot_not_free" });
    expect(rows).toHaveLength(0);
  });

  it("an archived client is not offered", async () => {
    state.clients = [{ id: "c1", name: "Anna Müller", archivedAt: "2026-01-01" }];
    const { store } = memoryStore();
    expect(await proposeCreateAppointment(session(), store, { clientName: "Anna Müller", serviceId: "s1", staffName: "Eva", date: "2026-12-03", time: "11:00" })).toMatchObject({ error: "client_not_found" });
  });

  it("move and cancel need a visible, upcoming, active appointment; busy / private ones are 'not found'", async () => {
    const { store } = memoryStore();
    expect(await proposeMoveAppointment(session(), store, { appointmentId: "a1", date: "2026-12-03", time: "11:00" })).toMatchObject({ proposed: true, card: { fromDate: "2026-12-03", fromTime: "10:00", time: "11:00" } });
    expect(await proposeCancelAppointment(session(), store, { appointmentId: "a1" })).toMatchObject({ proposed: true, card: { kind: "cancel_appointment" } });
    state.appointment = { ...state.appointment, status: "completed" };
    expect(await proposeCancelAppointment(session(), store, { appointmentId: "a1" })).toMatchObject({ error: "appointment_not_changeable" });
    state.appointment = { ...state.appointment, status: "confirmed", visibility: "private" };
    expect(await proposeCancelAppointment(session(), store, { appointmentId: "a1" })).toMatchObject({ error: "appointment_not_found" });
    state.appointment = { masked: true };
    expect(await proposeMoveAppointment(session(), store, { appointmentId: "a1", date: "2026-12-03", time: "11:00" })).toMatchObject({ error: "appointment_not_found" });
    state.appointment = undefined;
    expect(await proposeMoveAppointment(session(), store, { appointmentId: "zzz", date: "2026-12-03", time: "11:00" })).toMatchObject({ error: "appointment_not_found" });
  });

  it("staff may propose booking and moving but not cancelling; the tools follow the role", async () => {
    const { store } = memoryStore();
    await expect(proposeCancelAppointment(session("staff"), store, { appointmentId: "a1" })).rejects.toBeInstanceOf(PermissionDeniedError);
    const names = (role: Session["role"]) => buildAssistantTools(session(role), { store, onCard: () => {} }).map((t) => t.name);
    expect(names("staff")).toEqual(expect.arrayContaining(["proposeBookAppointment", "proposeMoveAppointment"]));
    expect(names("staff")).not.toContain("proposeCancelAppointment");
    expect(names("owner")).toContain("proposeCancelAppointment");
    expect(names("accountant")).toEqual([]);
  });

  it("without the flag the tool set stays read-only", () => {
    expect(buildAssistantTools(session("owner")).map((t) => t.name).some((n) => n.startsWith("propose"))).toBe(false);
  });

  it("caps the number of open proposals", async () => {
    const { store } = memoryStore();
    for (let i = 0; i < MAX_OPEN_PROPOSALS; i++) expect(await proposeCancelAppointment(session(), store, { appointmentId: "a1" })).toMatchObject({ proposed: true });
    expect(await proposeCancelAppointment(session(), store, { appointmentId: "a1" })).toMatchObject({ proposed: false, error: "too_many_open_proposals" });
  });

  it("what the model learns about a proposal says that nothing has changed and carries no ids", async () => {
    const { store } = memoryStore();
    const cards: unknown[] = [];
    const tool = buildAssistantTools(session(), { store, onCard: (c) => cards.push(c) }).find((t) => t.name === "proposeCancelAppointment")!;
    const out = await tool.execute({ appointmentId: "a1" });
    expect(cards).toHaveLength(1);
    expect(JSON.stringify(out)).toContain("Nothing has been changed");
    expect(JSON.stringify(out)).not.toMatch(/Anna|0000/);
  });
});

describe("confirming — the server does the change, once", () => {
  async function propose(kind: "create" | "move" | "cancel", store: AiActionStore) {
    const r =
      kind === "create"
        ? await proposeCreateAppointment(session(), store, { clientName: "Anna Müller", serviceId: "s1", staffName: "Eva", date: "2026-12-03", time: "11:00" })
        : kind === "move"
          ? await proposeMoveAppointment(session(), store, { appointmentId: "a1", date: "2026-12-03", time: "11:00" })
          : await proposeCancelAppointment(session(), store, { appointmentId: "a1" });
    if (!r.proposed) throw new Error("not proposed");
    return r.card.id;
  }

  it("confirm books through the appointment service with source 'assistant', price and length from the service, status confirmed", async () => {
    const { store } = memoryStore();
    const id = await propose("create", store);
    expect(await resolveAiAction(session(), { id, decision: "confirm" }, deps(store))).toEqual({ status: "done" });
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0].args[1]).toMatchObject({ client: "Anna Müller", clientId: "c1", serviceId: "s1", staffId: "t1", durationMinutes: 30, price: 55, currency: "EUR", status: "confirmed", visibility: "normal", financialBucket: "main", paid: false, notes: "" });
    expect(state.calls[0].args[2]).toEqual({ source: "assistant" });
  });

  it("confirm moves and cancels through the existing service", async () => {
    const { store } = memoryStore();
    await resolveAiAction(session(), { id: await propose("move", store), decision: "confirm" }, deps(store));
    await resolveAiAction(session(), { id: await propose("cancel", store), decision: "confirm" }, deps(store));
    expect(state.calls.map((c) => c.fn)).toEqual(["move", "cancel"]);
    expect(state.calls[0].args[1]).toEqual({ id: "a1", date: "2026-12-03", time: "11:00" });
    expect(state.calls[1].args[1]).toBe("a1");
    expect(state.calls.every((c) => (c.args[c.args.length - 1] as { source: string }).source === "assistant")).toBe(true);
  });

  it("a card works once: a second press (or a replay) does nothing", async () => {
    const { store } = memoryStore();
    const id = await propose("cancel", store);
    expect(await resolveAiAction(session(), { id, decision: "confirm" }, deps(store))).toEqual({ status: "done" });
    expect(await resolveAiAction(session(), { id, decision: "confirm" }, deps(store))).toEqual({ status: "gone" });
    expect(await resolveAiAction(session(), { id, decision: "reject" }, deps(store))).toEqual({ status: "gone" });
    expect(state.calls).toHaveLength(1);
  });

  it("reject changes nothing", async () => {
    const { store } = memoryStore();
    const id = await propose("cancel", store);
    expect(await resolveAiAction(session(), { id, decision: "reject" }, deps(store))).toEqual({ status: "rejected" });
    expect(await resolveAiAction(session(), { id, decision: "confirm" }, deps(store))).toEqual({ status: "gone" });
    expect(state.calls).toEqual([]);
  });

  it("another user or another workspace cannot use the card", async () => {
    const { store } = memoryStore();
    const id = await propose("cancel", store);
    expect(await resolveAiAction({ ...session(), userId: "u2" }, { id, decision: "confirm" }, deps(store))).toEqual({ status: "gone" });
    expect(await resolveAiAction({ ...session(), workspaceId: "22222222-2222-4222-8222-222222222222" }, { id, decision: "confirm" }, deps(store))).toEqual({ status: "gone" });
    expect(state.calls).toEqual([]);
  });

  it("reports why a confirmed change failed, and marks the card failed (no retry)", async () => {
    const { store, rows } = memoryStore();
    state.failWith = new BusinessRuleError("taken", "staff_conflict");
    const id = await propose("create", store);
    expect(await resolveAiAction(session(), { id, decision: "confirm" }, deps(store))).toEqual({ status: "failed", reason: "slot_taken" });
    expect(rows[0].status).toBe("failed");
    state.failWith = new BusinessRuleError("hours", "outside_working_hours");
    expect(await resolveAiAction(session(), { id: await propose("move", store), decision: "confirm" }, deps(store))).toEqual({ status: "failed", reason: "outside_hours" });
    state.failWith = new PermissionDeniedError("staff", "appointments.cancel");
    expect(await resolveAiAction(session(), { id: await propose("cancel", store), decision: "confirm" }, deps(store))).toEqual({ status: "failed", reason: "forbidden" });
  });

  it("is refused for the accountant, a demo workspace, a switched-off flag and over the rate limit", async () => {
    const { store } = memoryStore();
    const id = await propose("cancel", store);
    const code = (p: Promise<unknown>) => p.then(() => "ok", (e: { code?: string }) => e.code);
    expect(await code(resolveAiAction(session("accountant"), { id, decision: "confirm" }, deps(store)))).toBe("forbidden");
    expect(await code(resolveAiAction({ ...session(), workspaceId: "demo-salon" }, { id, decision: "confirm" }, deps(store)))).toBe("unavailable");
    expect(await code(resolveAiAction(session(), { id, decision: "confirm" }, { ...deps(store), featureEnabled: false }))).toBe("unavailable");
    const full: RateLimiter = { hit: async () => ({ allowed: false, remaining: 0, retryAfterSeconds: 30 }) };
    expect(await code(resolveAiAction(session(), { id, decision: "confirm" }, { ...deps(store), limiter: full }))).toBe("limit_reached");
    expect(state.calls).toEqual([]);
  });
});

describe("system prompt", () => {
  it("is read-only unless actions are on; with actions it demands the confirmation card", () => {
    const ctx = { today: "2026-12-02", timeZone: "Europe/Berlin" };
    expect(buildSystemPrompt(ctx)).toMatch(/read-only/);
    expect(buildSystemPrompt(ctx)).not.toMatch(/PROPOSE/);
    const on = buildSystemPrompt({ ...ctx, actions: true });
    expect(on).toMatch(/NOTHING changes until the user presses Confirm/);
    expect(on).not.toMatch(/read-only/);
  });
});
