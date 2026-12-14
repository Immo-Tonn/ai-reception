import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicCatalog } from "@/server/booking/publicBooking.service";

const state = vi.hoisted(() => ({ slots: [] as { time: string; staffId: string; staffName: string; resourceId: null }[], dates: [] as string[] }));
vi.mock("@/server/booking/publicBooking.service", () => ({
  computeSlots: async () => state.slots,
  computeAvailableDatesForCatalog: async () => state.dates,
}));

import { buildPublicTools, MAX_PROPOSALS, type BookingProposal } from "../tools/publicTools";

const SID = "11111111-1111-4111-8111-111111111111";
const catalog = {
  workspace: { id: "w", slug: "s", name: "My Salon", timezone: "Europe/Berlin", autoConfirm: true },
  profile: { description: "Nice", phone: "+49 30 1", email: "a@b.de", website: "", addressLine1: "Main St 1", postalCode: "10115", city: "Berlin", country: "DE" },
  services: [
    { id: SID, name: "Cut", description: "Short", durationMinutes: 30, price: 40, currency: "EUR", allowedStaffIds: [], active: true },
    { id: "22222222-2222-4222-8222-222222222222", name: "Old", durationMinutes: 30, price: 10, currency: "EUR", active: false },
  ],
  staff: [{ id: "st-you", name: "You", title: "" }, { id: "st-anna", name: "Anna", title: "Stylist" }],
} as unknown as PublicCatalog;

function tools() {
  const proposals: BookingProposal[] = [];
  const list = buildPublicTools(catalog, { admin: {} as never }, proposals);
  const get = (name: string) => list.find((t) => t.name === name)!;
  return { proposals, get };
}

beforeEach(() => {
  state.slots = [];
  state.dates = [];
});

describe("public tools", () => {
  it("services: only active ones, whitelisted fields, never a price", async () => {
    const out = (await tools().get("listServices").execute({})) as { services: Record<string, unknown>[] };
    expect(out.services).toEqual([{ id: SID, name: "Cut", description: "Short", durationMinutes: 30 }]);
    expect(JSON.stringify(out)).not.toMatch(/price|EUR|40/);
  });

  it("team: the internal 'You' placeholder is shown as the business name", async () => {
    const out = (await tools().get("listTeam").execute({})) as { team: { name: string }[] };
    expect(out.team.map((t) => t.name)).toEqual(["My Salon", "Anna"]);
  });

  it("business info is the public profile only", async () => {
    const out = (await tools().get("getBusinessInfo").execute({})) as Record<string, string>;
    expect(out).toMatchObject({ name: "My Salon", address: "Main St 1, 10115 Berlin, DE", phone: "+49 30 1" });
  });

  it("slots: capped, sorted, names the person for each time; unknown service / person are reported", async () => {
    state.slots = [
      { time: "11:00", staffId: "st-anna", staffName: "Anna", resourceId: null },
      { time: "09:00", staffId: "st-you", staffName: "You", resourceId: null },
    ];
    const t = tools().get("findAvailableSlots");
    expect(await t.execute({ serviceId: SID, date: "2026-12-15" })).toMatchObject({
      slots: [{ time: "09:00", staff: "My Salon" }, { time: "11:00", staff: "Anna" }],
      total: 2,
    });
    expect(await t.execute({ serviceId: "33333333-3333-4333-8333-333333333333", date: "2026-12-15" })).toEqual({ error: "service_not_found" });
    expect(await t.execute({ serviceId: SID, date: "2026-12-15", staffName: "Nobody" })).toMatchObject({ error: "staff_not_found" });
  });

  it("proposeBooking: only a time that is really free; nothing is booked, only a proposal is collected (max 3)", async () => {
    const { get, proposals } = tools();
    const propose = get("proposeBooking");
    state.slots = [{ time: "10:00", staffId: "st-anna", staffName: "Anna", resourceId: null }];
    expect(await propose.execute({ serviceId: SID, date: "2026-12-15", time: "10:30" })).toMatchObject({ ok: false, reason: "not_free" });
    expect(proposals).toHaveLength(0);
    expect(await propose.execute({ serviceId: SID, date: "2026-12-15", time: "10:00", staffName: "anna" })).toMatchObject({ ok: true });
    expect(proposals).toEqual([{ serviceId: SID, serviceName: "Cut", staffId: "st-anna", staffName: "Anna", date: "2026-12-15", time: "10:00" }]);
    for (let i = 0; i < MAX_PROPOSALS; i++) await propose.execute({ serviceId: SID, date: "2026-12-15", time: "10:00" });
    expect(proposals).toHaveLength(MAX_PROPOSALS);
  });

  it("rejects malformed tool input (the model cannot smuggle a path or a free-text id)", async () => {
    const t = tools().get("findAvailableSlots");
    await expect(t.execute({ serviceId: "../etc", date: "2026-12-15" })).rejects.toThrow();
    await expect(t.execute({ serviceId: SID, date: "15.12.2026" })).rejects.toThrow();
  });
});
