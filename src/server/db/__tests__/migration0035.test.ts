import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createMigratedDb, type Actor } from "./pg";

/**
 * 0035: ai_usage. Signed-in users can only READ (owner/admin of their own workspace);
 * nobody but the server inserts; the global month total is service-role only.
 * Why it matters: a member who could insert would exhaust the shared AI budget for everybody.
 */
const OWNER = "aaaaaaaa-0000-4000-8000-000000000351";
const OTHER_OWNER = "bbbbbbbb-0000-4000-8000-000000000352";
const STAFF = "cccccccc-0000-4000-8000-000000000353";
const svc: Actor = { kind: "service" };
const user = (id: string): Actor => ({ kind: "user", id });

let db: PGlite;
let ws: string, otherWs: string;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const run = <T = Record<string, unknown>>(actor: Actor, sql: string, p: unknown[] = []) =>
  as(db, actor, async () => (await db.query<T>(sql, p)).rows);
const errOf = async (p: Promise<unknown>) => p.then(() => "ok", (e: { message?: string }) => e.message ?? "error");
const insert = (actor: Actor, workspace: string, input = 10, output = 5) =>
  run(actor, "insert into public.ai_usage (workspace_id, user_id, model, input_tokens, output_tokens) values ($1,$2,'m',$3,$4)", [workspace, OWNER, input, output]);

beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(`insert into auth.users (id,email) values ('${OWNER}','o@t.invalid'),('${OTHER_OWNER}','x@t.invalid'),('${STAFF}','s@t.invalid')`);
  const prov = async (u: string, e: string, slug: string) =>
    (await run<{ out_workspace_id: string }>(svc, "select * from public.provision_workspace($1,$2,'Owner','Biz',$3,'en')", [u, e, slug]))[0].out_workspace_id;
  ws = await prov(OWNER, "o@t.invalid", "ai-a");
  otherWs = await prov(OTHER_OWNER, "x@t.invalid", "ai-b");
  await db.exec(`
    insert into profiles (id, email) values ('${STAFF}','s@t.invalid');
    insert into workspace_members (workspace_id, profile_id, role) values ('${ws}','${STAFF}','staff');`);
}, 120_000);

afterAll(async () => {
  await db.close();
});

describe("0035 ai_usage", () => {
  it("privileges: users and anon read-only/none, the service role inserts and reads, nobody updates or deletes", async () => {
    const rows = await q<Record<string, boolean | string>>(`
      select r.rolname,
             has_table_privilege(r.rolname, 'public.ai_usage', 'INSERT') as i,
             has_table_privilege(r.rolname, 'public.ai_usage', 'UPDATE') as u,
             has_table_privilege(r.rolname, 'public.ai_usage', 'DELETE') as d,
             has_table_privilege(r.rolname, 'public.ai_usage', 'TRUNCATE') as t,
             has_table_privilege(r.rolname, 'public.ai_usage', 'SELECT') as s
        from pg_roles r where r.rolname in ('anon','authenticated','service_role')`);
    const by = Object.fromEntries(rows.map((r) => [r.rolname as string, r]));
    expect(by.anon).toMatchObject({ i: false, u: false, d: false, t: false, s: false });
    expect(by.authenticated).toMatchObject({ i: false, u: false, d: false, t: false, s: true });
    expect(by.service_role).toMatchObject({ i: true, u: false, d: false, t: false, s: true });
  });

  it("only a select policy exists", async () => {
    const pol = await q<{ policyname: string; cmd: string }>("select policyname, cmd from pg_policies where schemaname='public' and tablename='ai_usage'");
    expect(pol).toEqual([{ policyname: "ai_usage_select", cmd: "SELECT" }]);
  });

  it("a member or owner cannot fake usage through the API; the service role can record it", async () => {
    expect(await errOf(insert(user(STAFF), ws, 9_999_999))).toMatch(/permission denied|row-level security/i);
    expect(await errOf(insert(user(OWNER), ws, 9_999_999))).toMatch(/permission denied|row-level security/i);
    expect(await errOf(insert({ kind: "anon" }, ws))).toMatch(/permission denied/i);
    expect(await errOf(insert(svc, ws, 100, 50))).toBe("ok");
    expect(await errOf(insert(svc, otherWs, 7, 3))).toBe("ok");
  });

  it("values are bounded", async () => {
    expect(await errOf(insert(svc, ws, -1, 0))).toMatch(/check/i);
    expect(await errOf(insert(svc, ws, 5_000_001, 0))).toMatch(/check/i);
  });

  it("owner/admin read their own workspace only; a plain staff member reads nothing", async () => {
    const own = await run<{ workspace_id: string }>(user(OWNER), "select workspace_id from public.ai_usage");
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((r) => r.workspace_id === ws)).toBe(true);
    expect(await run(user(STAFF), "select 1 from public.ai_usage")).toEqual([]);
  });

  it("the month total (all workspaces) is service-role only and counts this month", async () => {
    const [t] = await run<{ input_tokens: string; output_tokens: string }>(svc, "select * from public.ai_usage_month_totals()");
    expect(Number(t.input_tokens)).toBe(107);
    expect(Number(t.output_tokens)).toBe(53);
    for (const actor of [user(OWNER), user(STAFF), { kind: "anon" } as Actor]) {
      expect(await errOf(run(actor, "select * from public.ai_usage_month_totals()"))).toMatch(/permission denied/i);
    }
  });

  it("rows of an earlier month are not part of the current total", async () => {
    await db.exec(`insert into public.ai_usage (workspace_id, model, input_tokens, output_tokens, created_at)
      values ('${ws}','m',1000000,1000000, date_trunc('month', now()) - interval '1 day')`);
    const [t] = await run<{ input_tokens: string }>(svc, "select * from public.ai_usage_month_totals()");
    expect(Number(t.input_tokens)).toBe(107);
  });
});
