/**
 * Retakes the pictures of /help/business and /help/client. Read docs/HELP_GUIDES.md first.
 *   BASE_URL=http://localhost:3000 PLAYWRIGHT=/path/to/playwright-core node scripts/help-screenshots.mjs ru
 * Creates test accounts, so it only runs against this computer.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import sharp from "sharp";

const B = process.env.BASE_URL ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(B).hostname)) throw new Error("Only a local copy may be used: the script creates test accounts");
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright-core");
const launch = () => chromium.launch({ channel: "chrome", headless: true });
const L = process.argv[2];
const M = (await import(`../src/lib/i18n/data/${L}.ts`))[L];
// Invented salon, owner, service and client.
const X = { ru: ["Салон Анны", "Анна", "Стрижка", "Мария"], uk: ["Салон Анни", "Анна", "Стрижка", "Марія"], de: ["Salon Anna", "Anna", "Haarschnitt", "Maria"], en: ["Anna's Salon", "Anna", "Haircut", "Maria"] }[L];
const OUT = `public/static/help/${L}`;
const SHOTS = "src/content/help/shots.json";
const W = 390, H = 700;
const meta = {};
const b = await launch();
  const mk = async () => { const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await c.addCookies([{ name: "serviceos_locale", value: L, url: B }, { name: "serviceos_theme", value: "light", url: B }]);
  const p = await c.newPage(); p.setDefaultTimeout(12000); return p; };
const place = (t) => t.evaluate((e) => {
  const r = e.getBoundingClientRect();
  return [r.x / innerWidth, r.y / innerHeight, r.width / innerWidth, r.height / innerHeight].map((v) => Math.round(v * 1000) / 10);
});
/** Takes the picture and remembers where the button is. Repeats until the button stands still. */
const cap = async (p, id, target) => {
  const t = target.first();
  await t.waitFor();
  await t.evaluate((e) => {
    e.style.scrollMarginBottom = "100px";
    e.style.scrollMarginTop = "80px";
    e.scrollIntoView({ block: "nearest", behavior: "instant" });
  });
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    document.activeElement?.blur();
    // Local addresses must not appear in the pictures.
    for (const i of document.querySelectorAll("input[readonly]")) if (/localhost/.test(i.value)) i.value = "https://livetermin.de/book/salon-anna";
    const w = document.createTreeWalker(document.body, 4);
    while (w.nextNode()) if (/@example\.test/.test(w.currentNode.data)) w.currentNode.data = w.currentNode.data.replace(/\S+@example\.test/, "maria@example.com");
  });
  for (let n = 0; n < 6; n++) {
    const before = await place(t);
    const png = await p.screenshot();
    const after = await place(t);
    if (String(before) === String(after) && before[1] >= 0 && before[1] + before[3] <= 100.2) {
      meta[id] = before;
      await sharp(png).resize(640).webp({ quality: 74 }).toFile(`${OUT}/${id}.webp`);
      return;
    }
    await p.waitForTimeout(400);
  }
  throw new Error(`the button of ${id} keeps moving or is off screen`);
};
const btn = (p, n) => p.getByRole("button", { name: n, exact: true });
  const lnk = (p, h) => p.locator(`main a[href$="${h}"], a[href$="${h}"]`).locator("visible=true");
const dlg = (p) => p.locator('[role="dialog"]'); let step = ""; 
try {
  const o = await mk(); step = "signup";
  await o.goto(B);
  await cap(o, "start-1", lnk(o, "/business"));
  await o.goto(B + "/signup");
  await o.locator("input[type=text]").first().fill(X[0]);
  await o.locator("input[type=email]").fill("anna@example.com");
  await o.locator("input[type=password]").fill("e2e-local-pass-1");
  await cap(o, "start-2", o.locator("button[type=submit]"));
  await o.locator("input[type=email]").fill(`g${L}${Date.now()}@example.test`);
  await o.locator("button[type=submit]").click();
  await o.waitForURL("**/onboarding/**");
  const slug = o.url().split("/").pop();
  const ob = M.onboarding;
  await btn(o, ob.industryBeauty).click();
  await cap(o, "start-3", btn(o, ob.industryBeauty));
  await btn(o, ob.next).click();
  const i = o.locator("input");
  await i.nth(0).fill(X[2]);
  await i.nth(1).fill("45");
  await i.nth(2).fill("30");
  await cap(o, "start-4", btn(o, ob.next));
  await btn(o, ob.next).click();
  await o.getByText(ob.hoursTitle).waitFor();
  await btn(o, ob.next).click();
  await o.getByText(ob.readyLinkLabel).waitFor({ timeout: 20000 });
  await cap(o, "start-5", o.locator("input[readonly]").locator("xpath=following::button[1]"));
  step = "settings";
  await o.goto(`${B}/${slug}/more`);
  await cap(o, "services-1", lnk(o, `/${slug}/settings`));
  await o.goto(`${B}/${slug}/settings`);
  await o.addStyleTag({ content: "[class*=noticeInline]{display:none!important}" });
  await cap(o, "services-2", lnk(o, "/settings/services"));
  await cap(o, "team-1", lnk(o, "/settings/hours"));
  await cap(o, "team-3", lnk(o, "/settings/staff"));
  await cap(o, "link-1", o.locator("input[readonly]").first().locator("xpath=following::button[1]"));
  await o.goto(`${B}/${slug}/settings/services`);
  await cap(o, "services-3", btn(o, M.servicesSettings.add ?? "x").or(o.locator("main button:visible").last()).last());
  await o.goto(`${B}/${slug}/settings/hours`);
  await o.waitForTimeout(700);
  await cap(o, "team-2", o.locator("main input[type=time]").first());
  await o.goto(`${B}/${slug}/settings/staff`);
  await o.waitForTimeout(700);
  await cap(o, "team-4", o.locator("main button:visible").last());
  step = "book";
  const K = M.booking, C = M.client;
  const c = await mk();
  await c.goto(`${B}/book/${slug}`);
  await cap(c, "book-1", c.locator("main button", { hasText: X[2] }));
  await c.locator("main button", { hasText: X[2] }).first().click();
  await c.getByText(K.anyStaff).waitFor();
  await cap(c, "book-2", c.locator("button", { hasText: K.anyStaff }));
  await c.locator("button", { hasText: K.anyStaff }).click();
  const day = c.locator(`[role=group][aria-label="${K.stepDate}"] button:not([disabled])`);
  await day.nth(1).waitFor();
  await cap(c, "book-3", day.nth(1));
  await day.nth(1).click();
  const slot = c.locator(`[role=group][aria-label="${K.stepTime}"] button`);
  await slot.nth(4).waitFor();
  await cap(c, "book-4", slot.nth(4));
  await slot.nth(4).click();
  await c.locator("input[autocomplete=given-name]").fill(X[3]);
  await c.locator("input[type=email]").fill("maria@example.com");
  await cap(c, "book-5", c.locator("[data-booking-actions] button").last());
  await c.locator("input[type=email]").fill(`b${L}${Date.now()}@example.test`);
  await c.locator("[data-booking-actions] button").last().click();
  const acc = c.locator("a[class*=claimPrimary]");
  await acc.waitFor();
  await c.evaluate(() => scrollTo(0, 0));
  await cap(c, "status-1", c.locator("h1"));
  await cap(c, "mine-1", acc);
  step = "requests";
  await o.goto(`${B}/${slug}/today`);
  const row = o.locator("[class*=attentionList] a");
  await row.waitFor();
  await cap(o, "requests-1", row);
  await row.first().click();
  const Q = M.quickActions;
  await btn(dlg(o), Q.confirm).waitFor();
  await o.waitForTimeout(500);
  await cap(o, "requests-2", btn(dlg(o), Q.confirm));
  await cap(o, "requests-3", btn(dlg(o), Q.move));
  await cap(o, "requests-4", btn(dlg(o), Q.cancel));
  await btn(dlg(o), Q.confirm).click();
  await o.waitForTimeout(1500);
  step = "own";
  await o.goto(`${B}/${slug}/today`);
  await o.waitForTimeout(900);
  await cap(o, "manual-1", btn(o, M.nav.create));
  await btn(o, M.nav.create).click();
  const ap = dlg(o).locator("a,button", { hasText: M.quickCreate.appointmentHint });
  await ap.waitFor();
  await o.waitForTimeout(500);
  await cap(o, "manual-2", ap);
  await ap.click();
  await o.waitForTimeout(2200);
  await cap(o, "manual-3", dlg(o).locator("button[class*=trigger]"));
  await cap(o, "manual-4", dlg(o).locator("[class*=actions] button").last());
  step = "client";
  await c.goto(acc ? `${B}/client/signup?next=/client/bookings` : B).catch(() => {});
  await c.goBack();
  await c.waitForTimeout(800); if (await acc.count()) await acc.click(); else await c.goto(`${B}/client/signup`);
  await c.locator("input[name=fullName]").fill(X[3]);
  await c.locator("input[name=email]").fill("maria@example.com");
  await c.locator("input[name=password]").fill("e2e-local-pass-2");
  await cap(c, "mine-2", c.locator("button[type=submit]"));
  await c.locator("input[name=email]").fill(`c${L}${Date.now()}@example.test`);
  await c.locator("button[type=submit]").click();
  // Leaving earlier would interrupt the sign-up.
  await c.waitForURL((u) => !u.pathname.endsWith("/signup"), { timeout: 30000 });
  await c.waitForTimeout(3000);
  await c.goto(B + "/client");
  await cap(c, "mine-3", lnk(c, "/client/bookings"));
  await c.goto(B + "/client/bookings");
  await btn(c, C.reschedule).waitFor();
  await cap(c, "status-2", c.locator("[class*=cardTopRow] > *").last());
  await cap(c, "change-1", btn(c, C.reschedule));
  await cap(c, "change-3", btn(c, C.cancelBooking));
  await btn(c, C.reschedule).click();
  const ns = c.locator(`[role=group][aria-label="${C.pickTime}"] button`);
  await ns.nth(2).waitFor();
  await ns.nth(2).click();
  await cap(c, "change-2", c.locator("button", { hasText: C.rescheduleConfirm }));
} catch (e) {
  console.error(L, "stopped at", step, e.message.slice(0, 300));
  process.exitCode = 1;
}
await b.close();
if (!process.exitCode) {
  const all = JSON.parse(fs.readFileSync(SHOTS, "utf8"));
  all[L] = Object.fromEntries(Object.entries(meta).sort(([a], [c]) => (a < c ? -1 : 1)));
  const lines = (o) => Object.entries(o).map(([k, v]) => `    "${k}": ${JSON.stringify(v)}`).join(",\n");
  fs.writeFileSync(SHOTS, `{\n${Object.entries(all).map(([l, o]) => `  "${l}": {\n${lines(o)}\n  }`).join(",\n")}\n}\n`);
  console.log(L, Object.keys(meta).length, "pictures");
}
