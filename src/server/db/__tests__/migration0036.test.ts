import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createMigratedDb, type Actor } from "./pg";

/**
 * 0036: ai_usage.channel + per-channel month total. (Set-up shared with 0035.) ai_usage. Signed-in users can only READ (owner/admin of their own workspace);
 * nobody but the server inserts; the global month total is service-role only.
 * Why it matters: a member who could insert would exhaust the shared AI budget for everybody.
 */
const OWNER = "aaaaaaaa-0000-4000-8000-000000000351";
const OTHER_OWNER = "bbbbbbbb-0000-4000-8000-000000000352";
const STAFF = "cccccccc-0000-4000-8000-000000000353";
const svc: Actor = { kind: "service" };
const user = (id: string): Actor => ({ kind: "user", id });

let db: PGlite;
let ws: string;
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
  ws = await prov(OWNER, "o@t.invalid", "ai36-a");
  await prov(OTHER_OWNER, "x@t.invalid", "ai36-b");
  await db.exec(`
    insert into profiles (id, email) values ('${STAFF}','s@t.invalid');
    insert into workspace_members (workspace_id, profile_id, role) values ('${ws}','${STAFF}','staff');`);
}, 120_000);

afterAll(async () => {
  await db.close();
});

describe("0036 ai_usage.channel", () => {
  it("existing and default rows are 'staff'; only 'staff' and 'public' are allowed", async () => {
    expect(await errOf(insert(svc, ws, 1, 1))).toBe("ok");
    expect((await q<{ channel: string }>("select channel from public.ai_usage"))[0].channel).toBe("staff");
    expect(await errOf(run(svc, "insert into public.ai_usage (workspace_id, model, input_tokens, output_tokens, channel) values ($1,'m',1,1,'bot')", [ws]))).toMatch(/check/i);
  });

  it("the public assistant records a row without a user; users still cannot write", async () => {
    expect(await errOf(run(svc, "insert into public.ai_usage (workspace_id, user_id, model, input_tokens, output_tokens, channel) values ($1,null,'m',30,10,'public')", [ws]))).toBe("ok");
    expect(await errOf(run(user(STAFF), "insert into public.ai_usage (workspace_id, model, input_tokens, output_tokens, channel) values ($1,'m',1,1,'public')", [ws]))).toMatch(/permission denied|row-level security/i);
  });

  it("month total by channel counts only that channel; service role only", async () => {
    const [pub] = await run<{ input_tokens: string; output_tokens: string }>(svc, "select * from public.ai_usage_month_totals_by_channel('public')");
    expect([Number(pub.input_tokens), Number(pub.output_tokens)]).toEqual([30, 10]);
    const [staff] = await run<{ input_tokens: string }>(svc, "select * from public.ai_usage_month_totals_by_channel('staff')");
    expect(Number(staff.input_tokens)).toBe(1);
    for (const actor of [user(OWNER), user(STAFF), { kind: "anon" } as Actor]) {
      expect(await errOf(run(actor, "select * from public.ai_usage_month_totals_by_channel('public')"))).toMatch(/permission denied/i);
    }
  });

  it("owner/admin still read their own workspace's usage including the channel", async () => {
    const rows = await run<{ channel: string }>(user(OWNER), "select channel from public.ai_usage where workspace_id = $1", [ws]);
    expect(rows.map((r) => r.channel).sort()).toEqual(["public", "staff"]);
  });
});
