import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createMigratedDb } from "@/server/db/__tests__/pg";
import { createPgliteSupabaseClient } from "@/server/db/__tests__/supabasePglite";

/**
 * The internal calendar must refuse a team member the service does not allow
 * (`service_staff`), the same rule the form enforces (formStaff.ts) and Public
 * Booking enforces. An existing appointment keeps its person while its service is
 * unchanged (editing time or notes must stay possible).
 */
let current: SupabaseClient;
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon";
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => current }));

const { getSession } = await import("@/server/auth/session");
const appointmentsService = await import("@/server/services/appointments.service");
const clientsService = await import("@/server/services/clients.service");

const OWNER = "aaaaaaaa-0000-4000-8000-0000000000a1";

let db: PGlite;
let slug: string;
let wsId: string;
let ownerStaff: string; // allowed for the restricted service
let otherStaff: string; // NOT allowed for the restricted service
let plainSvc: string; // no restriction: everyone
let restrictedSvc: string; // only ownerStaff
let monday: string;
let clientId: string;

const as = (id: string) => (current = createPgliteSupabaseClient(db, { kind: "user", id }));
const service = () => createPgliteSupabaseClient(db, { kind: "service" });
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;

function nextMonday() {
  const d0 = new Date(Date.now() + 3 * 86_400_000);
  for (let i = 0; i < 7; i++) {
    const t = new Date(d0.getTime() + i * 86_400_000);
    if (t.getUTCDay() === 1) return t.toISOString().slice(0, 10);
  }
  return d0.toISOString().slice(0, 10);
}

const input = (over: Record<string, unknown> = {}) => ({
  client: "Walk-in", clientId: undefined as string | undefined, service: "Plain", staff: "x", serviceId: undefined as string | undefined, staffId: undefined as string | undefined,
  resourceId: null, date: monday, time: "10:00", durationMinutes: 30, price: 40, currency: "EUR", notes: "",
  visibility: "normal" as const, financialBucket: "main" as const, status: "confirmed" as const, paid: false, ...over,
}) as never;
const withClient = (over: Record<string, unknown> = {}) => input({ clientId, ...over });

beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(`insert into auth.users (id,email) values ('${OWNER}','o@test.invalid')`);
  const r = (await service().rpc("provision_workspace", { p_user_id: OWNER, p_email: "o@test.invalid", p_full_name: "", p_business_name: "Biz", p_base_slug: "biz-rule", p_locale: "en" })).data as { out_workspace_id: string; out_slug: string }[];
  wsId = r[0].out_workspace_id;
  slug = r[0].out_slug;
  ownerStaff = (await q<{ id: string }>("select id from staff_profiles where workspace_id=$1", [wsId]))[0].id;
  otherStaff = (await q<{ id: string }>("insert into staff_profiles (workspace_id, name) values ($1,'Bob') returning id", [wsId]))[0].id;
  plainSvc = (await q<{ id: string }>("insert into services (workspace_id,name,duration_minutes,price) values ($1,'Plain',30,40) returning id", [wsId]))[0].id;
  restrictedSvc = (await q<{ id: string }>("insert into services (workspace_id,name,duration_minutes,price) values ($1,'Restricted',30,40) returning id", [wsId]))[0].id;
  await db.query("insert into service_staff (service_id, staff_id) values ($1,$2)", [restrictedSvc, ownerStaff]);
  monday = nextMonday();
  as(OWNER);
  clientId = (await clientsService.createClient(await getSession(slug), { name: "Walk-in", email: "walkin@example.test", phone: "+49 1", tags: [], notes: "" })).id;
}, 90_000);

afterAll(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
});

async function session() {
  as(OWNER);
  return getSession(slug);
}

describe("service → team member rule in the internal calendar", () => {
  it("refuses a team member the service does not allow when creating", async () => {
    const s = await session();
    await expect(
      appointmentsService.createAppointment(s, withClient({ service: "Restricted", serviceId: restrictedSvc, staff: "Bob", staffId: otherStaff, time: "10:00" })),
    ).rejects.toMatchObject({ code: "staff_not_allowed" });
  });

  it("accepts an allowed team member", async () => {
    const s = await session();
    await expect(
      appointmentsService.createAppointment(s, withClient({ service: "Restricted", serviceId: restrictedSvc, staff: "You", staffId: ownerStaff, time: "10:00" })),
    ).resolves.toMatchObject({ service: "Restricted" });
  });

  it("a service without a restriction accepts everyone", async () => {
    const s = await session();
    await expect(
      appointmentsService.createAppointment(s, withClient({ service: "Plain", serviceId: plainSvc, staff: "Bob", staffId: otherStaff, time: "10:00" })),
    ).resolves.toMatchObject({ staff: "Bob" });
  });

  it("changing the service of an existing appointment to one that does not allow its person is refused", async () => {
    const s = await session();
    const appt = await appointmentsService.createAppointment(s, withClient({ service: "Plain", serviceId: plainSvc, staff: "Bob", staffId: otherStaff, time: "11:00" }));
    await expect(
      appointmentsService.updateAppointment(s, appt.id, { service: "Restricted", serviceId: restrictedSvc }),
    ).rejects.toMatchObject({ code: "staff_not_allowed" });
  });

  it("changing the person of an existing appointment to one the service does not allow is refused", async () => {
    const s = await session();
    const appt = await appointmentsService.createAppointment(s, withClient({ service: "Restricted", serviceId: restrictedSvc, staff: "You", staffId: ownerStaff, time: "12:00" }));
    await expect(
      appointmentsService.updateAppointment(s, appt.id, { staff: "Bob", staffId: otherStaff }),
    ).rejects.toMatchObject({ code: "staff_not_allowed" });
  });

  it("an existing appointment keeps its person while the service is unchanged (time and notes stay editable)", async () => {
    const s = await session();
    // The restriction was added AFTER this appointment was booked with Bob.
    const appt = await appointmentsService.createAppointment(s, withClient({ service: "Plain", serviceId: plainSvc, staff: "Bob", staffId: otherStaff, time: "13:00" }));
    await db.query("insert into service_staff (service_id, staff_id) values ($1,$2)", [plainSvc, ownerStaff]);
    await expect(appointmentsService.updateAppointment(s, appt.id, { notes: "late edit" })).resolves.toMatchObject({ notes: "late edit" });
    await expect(appointmentsService.updateAppointment(s, appt.id, { time: "14:00" })).resolves.toMatchObject({ time: "14:00" });
    await expect(appointmentsService.moveAppointment(s, { id: appt.id, date: monday, time: "15:00" })).resolves.toMatchObject({ time: "15:00" });
    await db.query("delete from service_staff where service_id=$1", [plainSvc]);
  });
});
