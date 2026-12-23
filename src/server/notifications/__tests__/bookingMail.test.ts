import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createNotificationService } from "@/features/notifications/notificationService";
import type { RenderedNotification } from "@/features/notifications/types";
import { createMigratedDb } from "@/server/db/__tests__/pg";
import { createPgliteSupabaseClient } from "@/server/db/__tests__/supabasePglite";
import { createMemoryRateLimiter } from "@/server/ratelimit/memoryRateLimiter";
import { D, makeWorld, PINNED_NOW, type Biz, type World } from "@/server/booking/__tests__/schedulingHarness";
import { safePersonName, sendBookingMail, type BookingMail } from "../bookingMail";
import { createResendProvider, readMailConfig } from "../resendProvider";

let db: PGlite;
let w: World;
let A: Biz;
let svc: string;
let staffId: string;
let sent: RenderedNotification[];
let limiter: ReturnType<typeof createMemoryRateLimiter>;

const service = () =>
  createNotificationService({
    providers: [{ channel: "EMAIL", send: async (m) => (sent.push(m), { channel: "EMAIL", ok: true, delivered: true }) }],
    reporter: () => {},
  });
const mail = (m: BookingMail, client: SupabaseClient = w.admin()) =>
  sendBookingMail({ db: client, service: service(), rateLimiter: limiter, baseUrl: "https://app.test" }, m);

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(PINNED_NOW));
  db = await createMigratedDb();
  w = makeWorld(db);
  A = await w.biz("studio");
  staffId = await w.staff(A, "Anna", { hours: { 1: [["09:00", "18:00"]], 2: [["09:00", "18:00"]] } });
  svc = await w.service(A, "Haircut & <b>Color</b>", 60);
  await w.q("update workspaces set name = 'Studio Eins', email = 'hallo@studio.test', phone = '+49 30 1', address_line1 = 'Teststr. 1', postal_code = '10115', city = 'Berlin' where id = $1", [A.ws]);
  await w.q("update profiles set locale = 'ru' where id = $1", [A.owner]);
}, 180_000);
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  sent = [];
  limiter = createMemoryRateLimiter();
});

const book = async (time: string, client: Record<string, string> = {}) =>
  (await w.book(A, svc, null, D.mon, time, { client: { ...w.guest(), ...client } })).appointmentId;

describe("booking e-mails", () => {
  it("client: own language, business as reply address, no owner-only link", async () => {
    const id = await book("09:00", { name: "Olena Koval", email: "olena@example.test", phone: "" });
    await w.q("update appointments set client_locale = 'uk' where id = $1", [id]);
    expect(await mail({ type: "BOOKING_REQUESTED", audience: "client", appointmentId: id })).toBe(true);
    expect(sent[0]).toMatchObject({ to: "olena@example.test", replyTo: "hallo@studio.test" });
    expect(sent[0].subject).toContain("Запит отримано");
    expect(sent[0].text).toContain("Olena Koval");
    expect(sent[0].text).toContain("09:00");
    expect(sent[0].text).not.toContain("/calendar");
    for (const contact of ["Teststr. 1, 10115 Berlin", "+49 30 1", "hallo@studio.test", "Labrity"]) {
      expect(sent[0].text).toContain(contact);
      expect(sent[0].html).toContain(contact);
    }
    expect(sent[0].html).toContain("tel:+49301");
    expect(sent[0].html).not.toContain("<b>Color");
  });

  it("business: goes to the owner in the owner's language, with a calendar link and no client contacts", async () => {
    const id = await book("10:00", { name: "Max Muster", email: "max@example.test", phone: "+49 170 5550001" });
    await mail({ type: "BOOKING_REQUESTED", audience: "business", appointmentId: id });
    const owner = (await w.q<{ email: string }>("select email from profiles where id = $1", [A.owner]))[0].email;
    expect(sent[0].to).toBe(owner);
    expect(sent[0].replyTo).toBeUndefined();
    expect(sent[0].subject).toContain("Новая заявка");
    expect(sent[0].text).toContain(`https://app.test/${A.slug}/calendar?date=${D.mon}&appointment=${id}`);
    expect(sent[0].text).not.toMatch(/max@example|5550001/);
    expect(sent[0].text).toContain("команда LiveTermin");
  });

  it("works before migration 0038 (German)", async () => {
    const id = await book("11:00");
    const real = w.admin();
    const old = {
      from: (table: string) => {
        const q = real.from(table);
        if (table !== "appointments") return q;
        return {
          select: (cols: string) =>
            cols.includes("client_locale")
              ? { eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: "42703" } }) }) }
              : q.select(cols),
        };
      },
    } as unknown as SupabaseClient;
    expect(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: id }, old)).toBe(true);
    expect(sent[0].subject).toContain("Termin bestätigt");
  });

  it("is silent for private and past appointments and clients without an address", async () => {
    const id = await book("12:00");
    await w.q("update appointments set visibility = 'private' where id = $1", [id]);
    expect(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: id })).toBe(false);
    await w.q("update appointments set visibility = 'normal' where id = $1", [id]);
    await w.q("update clients set email = '' where id = (select client_id from appointments where id = $1)", [id]);
    expect(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: id })).toBe(false);
    const other = await book("13:00");
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    expect(await mail({ type: "BOOKING_CANCELLED", audience: "client", appointmentId: other })).toBe(false);
    vi.setSystemTime(new Date(PINNED_NOW));
    expect(sent).toHaveLength(0);
  });

  it("announces only the first appointment of a series", async () => {
    const [first, second] = [await book("14:00"), await book("15:00")];
    const series = (await w.q<{ id: string }>("insert into appointment_series (workspace_id, frequency, occurrence_count) values ($1,'weekly',2) returning id", [A.ws]))[0].id;
    await w.q("update appointments set series_id = $1 where id = any($2)", [series, [first, second]]);
    expect(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: first })).toBe(true);
    expect(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: second })).toBe(false);
  });

  it("the business path reads as the signed-in user: a stranger's session sends nothing", async () => {
    const id = await book("16:00");
    const stranger = await w.user("stranger");
    const as = (user: string) => createPgliteSupabaseClient(db, { kind: "user", id: user });
    expect(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: id }, as(stranger))).toBe(false);
    expect(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: id }, as(A.owner))).toBe(true);
  });

  it("limits e-mails per address", async () => {
    const id = await book("17:00");
    const results: boolean[] = [];
    for (let i = 0; i < 17; i++) results.push(await mail({ type: "BOOKING_CONFIRMED", audience: "client", appointmentId: id }));
    expect(results.filter(Boolean)).toHaveLength(15);
  });

  it("shows the time before a move and says when it must be confirmed again", async () => {
    const id = (await w.book(A, svc, staffId, D.tue, "09:00")).appointmentId;
    await mail({ type: "BOOKING_RESCHEDULED", audience: "client", appointmentId: id, previous: { date: D.mon, time: "08:15" } });
    expect(sent[0].text).toContain("08:15");
    expect(sent[0].text).toContain("Wartet auf Bestätigung");
  });
});

describe("names typed by strangers", () => {
  it.each(["Anna Müller", "Jean-Luc O’Brien", "Марія", "Anna M."])("keeps %s", (n) => expect(safePersonName(n)).toBe(n));
  it.each(["Win at evil.com", "http://evil.test", "Call 0900 123", "A".repeat(61), "Hi\nBcc: x", "", null])("drops %s", (n) =>
    expect(safePersonName(n)).toBe(""),
  );
});

describe("Resend provider", () => {
  const message = { channel: "EMAIL", to: "a@b.test", subject: "S", text: "T", html: "<p>T</p>", event: {} } as unknown as RenderedNotification;
  const config = { apiKey: "key-secret", from: "LiveTermin <x@y.test>" };

  it("is off unless key and sender are both set", () => {
    expect(readMailConfig({})).toBeNull();
    expect(readMailConfig({ RESEND_API_KEY: "k" })).toBeNull();
    expect(readMailConfig({ RESEND_API_KEY: "k", BOOKING_EMAIL_FROM: " x@y.test " })).toEqual({ apiKey: "k", from: "x@y.test" });
  });

  it("retries once with the same idempotency key", async () => {
    const send = vi.fn().mockResolvedValueOnce(new Response("", { status: 503 })).mockResolvedValueOnce(new Response("{}", { status: 200 }));
    expect(await createResendProvider(config, send, async () => {}).send(message)).toMatchObject({ ok: true, delivered: true });
    const keys = send.mock.calls.map((c) => c[1].headers["Idempotency-Key"]);
    expect(keys[0]).toBeTruthy();
    expect(keys[0]).toBe(keys[1]);
  });

  it("does not retry a refused message and reports only a code", async () => {
    const send = vi.fn().mockResolvedValue(new Response("a@b.test key-secret", { status: 422 }));
    expect(await createResendProvider(config, send, async () => {}).send(message)).toEqual({ channel: "EMAIL", ok: false, delivered: false, error: "mail_http_422" });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
