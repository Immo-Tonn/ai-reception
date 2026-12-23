import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));
const notify = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/server/monitoring/alerts", () => ({ notify, serverAlert: (error: Error) => error.message }));

import { locales } from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n";
import { renderBillingEmail, type BillingMailType } from "@/features/notifications/templates/billing";
import { sendBillingMail } from "../billingMail";
import type { StripeConfig, StripeEvent } from "../stripe";

const WORKSPACE = "11111111-1111-4111-8111-111111111111";
const config: StripeConfig = { secretKey: "test-key", prices: { start: "price_s", business: "price_b", pro: "price_p" } };
const mail = { apiKey: "test", from: "LiveTermin <a@example.test>" };

const paidInvoice = {
  status: "paid", billing_reason: "subscription_create", amount_paid: 1000, amount_due: 1000, currency: "eur", number: "LT-0001",
  hosted_invoice_url: "https://invoice.example.test/i/1", attempt_count: 1, next_payment_attempt: null as number | null,
  parent: { subscription_details: { subscription: "sub_1" } } as unknown,
};
const activeSubscription = {
  id: "sub_1", status: "active", customer: "cus_1", metadata: { workspace_id: WORKSPACE }, cancel_at_period_end: false, cancel_at: null as number | null,
  items: { data: [{ price: { id: "price_b" }, current_period_end: 1_800_000_000 }] },
};

function fakeDb({ workspace = { slug: "salon", name: "Salon Test" } as unknown, locale = "ru", error = null as unknown } = {}) {
  const rows: Record<string, unknown> = {
    workspaces: workspace,
    workspace_members: [{ profile_id: "p1" }],
    profiles: { email: "owner@example.test", locale },
  };
  return {
    from: (table: string) => {
      const result = { data: rows[table], error: table === "workspaces" ? error : null };
      const chain: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
      for (const name of ["select", "eq", "order", "limit"]) chain[name] = () => chain;
      chain.maybeSingle = async () => result;
      return chain;
    },
  } as unknown as SupabaseClient;
}

interface Sent { subject: string; html: string; text: string; to: string[]; key: string }

function harness({ invoice = {}, subscription = {}, mailStatus = 200 } = {}) {
  const sent: Sent[] = [];
  const fetchImpl = (async (input: string, init: RequestInit) => {
    const url = String(input);
    if (url.startsWith("https://api.resend.com")) {
      sent.push({ ...JSON.parse(String(init.body)), key: (init.headers as Record<string, string>)["Idempotency-Key"] });
      return new Response("{}", { status: mailStatus });
    }
    return Response.json(url.includes("/invoices/") ? { ...paidInvoice, ...invoice } : { ...activeSubscription, ...subscription });
  }) as unknown as typeof fetch;
  return { sent, fetchImpl };
}

const event = (type: string, object: object = {}, previous?: Record<string, unknown>): StripeEvent => ({
  id: "evt_1", type, data: { object: { id: type.startsWith("invoice") ? "in_1" : "sub_1", ...object }, ...(previous ? { previous_attributes: previous } : {}) },
});

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  notify.mockClear();
});

describe("sendBillingMail", () => {
  it("confirms the first payment with the amount and the link to Stripe's invoice", async () => {
    const { sent, fetchImpl } = harness();
    expect(await sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, fetchImpl)).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(["owner@example.test"]);
    expect(sent[0].key).toBe("billing-evt_1");
    expect(sent[0].subject).toBe("Оплата прошла: тариф «Бизнес»");
    expect(sent[0].text).toMatch(/10,00\s€/);
    expect(sent[0].text).toContain("LT-0001");
    expect(sent[0].html).toContain("https://invoice.example.test/i/1");
  });

  it("tells a renewal from a first payment and from another invoice", async () => {
    for (const [reason, subject] of [["subscription_cycle", "Подписка продлена"], ["subscription_update", "Счёт от LiveTermin"]]) {
      const { sent, fetchImpl } = harness({ invoice: { billing_reason: reason } });
      await sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, fetchImpl);
      expect(sent[0].subject).toContain(subject);
    }
  });

  it("uses the same key when Stripe delivers an event twice", async () => {
    const { sent, fetchImpl } = harness();
    await sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, fetchImpl);
    await sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, fetchImpl);
    expect(new Set(sent.map((m) => m.key)).size).toBe(1);
  });

  it("reports a failed renewal at the first and the last attempt only", async () => {
    const attempt = async (attempt_count: number, next_payment_attempt: number | null, billing_reason = "subscription_cycle") => {
      const { sent, fetchImpl } = harness({ invoice: { status: "open", amount_paid: 0, billing_reason, attempt_count, next_payment_attempt } });
      await sendBillingMail(event("invoice.payment_failed"), config, fakeDb(), mail, fetchImpl);
      return sent;
    };
    const first = await attempt(1, 1_800_000_000);
    expect(first[0].subject).toBe("Не удалось списать оплату");
    expect(first[0].text).toMatch(/10,00\s€/);
    expect(await attempt(2, 1_800_000_000)).toHaveLength(0);
    expect(await attempt(4, null)).toHaveLength(1);
    expect(await attempt(1, null, "subscription_create")).toHaveLength(0);
  });

  it("confirms a cancellation with the end date, and its withdrawal", async () => {
    const canceled = harness({ subscription: { cancel_at_period_end: true } });
    await sendBillingMail(event("customer.subscription.updated", { cancel_at_period_end: true }, { cancel_at_period_end: false }), config, fakeDb(), mail, canceled.fetchImpl);
    expect(canceled.sent[0].subject).toBe("Подписка отменена");
    expect(canceled.sent[0].text).toContain("15 января 2027");
    const resumed = harness();
    await sendBillingMail(event("customer.subscription.updated", {}, { cancel_at_period_end: true }), config, fakeDb(), mail, resumed.fetchImpl);
    expect(resumed.sent[0].subject).toBe("Подписка снова активна");
  });

  it("announces another plan, but stays silent on the period change of a renewal", async () => {
    const items = (id: string) => ({ items: { data: [{ price: { id } }] } });
    const changed = harness();
    await sendBillingMail(event("customer.subscription.updated", items("price_b"), items("price_s")), config, fakeDb(), mail, changed.fetchImpl);
    expect(changed.sent[0].subject).toContain("Тариф изменён");
    const renewed = harness();
    expect(await sendBillingMail(event("customer.subscription.updated", items("price_b"), items("price_b")), config, fakeDb(), mail, renewed.fetchImpl)).toBe(false);
    expect(renewed.sent).toHaveLength(0);
  });

  it("confirms the end", async () => {
    const { sent, fetchImpl } = harness({ subscription: { status: "canceled" } });
    await sendBillingMail(event("customer.subscription.deleted"), config, fakeDb(), mail, fetchImpl);
    expect(sent[0].subject).toBe("Подписка закончилась");
  });

  it("sends nothing without mail settings, for a free invoice, a foreign workspace or another event", async () => {
    const { sent, fetchImpl } = harness();
    expect(await sendBillingMail(event("invoice.paid"), config, fakeDb(), null, fetchImpl)).toBe(false);
    expect(await sendBillingMail(event("checkout.session.completed"), config, fakeDb(), mail, fetchImpl)).toBe(false);
    expect(await sendBillingMail(event("invoice.paid"), config, fakeDb({ workspace: null }), mail, fetchImpl)).toBe(false);
    const free = harness({ invoice: { amount_paid: 0 } });
    expect(await sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, free.fetchImpl)).toBe(false);
    const oneOff = harness({ invoice: { parent: null } });
    expect(await sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, oneOff.fetchImpl)).toBe(false);
    expect([...sent, ...free.sent, ...oneOff.sent]).toHaveLength(0);
  });

  it("lets Stripe repeat a temporary failure, but not a refused e-mail", async () => {
    await expect(sendBillingMail(event("invoice.paid"), config, fakeDb({ error: { code: "x" } }), mail, harness().fetchImpl)).rejects.toThrow("mail_load_failed");
    await expect(sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, harness({ mailStatus: 500 }).fetchImpl)).rejects.toThrow("mail_http_500");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendBillingMail(event("invoice.paid"), config, fakeDb(), mail, harness({ mailStatus: 422 }).fetchImpl)).toBe(false);
    expect(notify).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain("owner@");
  });
});

describe("renderBillingEmail", () => {
  const types: BillingMailType[] = ["started", "renewed", "invoice", "failed", "canceled", "resumed", "changed", "ended"];

  it.each(locales.flatMap((locale) => types.map((type) => [locale, type] as const)))("%s %s: complete and escaped", (locale, type) => {
    const { billing } = getMessages(locale);
    const names = { billing: billing.title, manage: billing.manage, resume: billing.resume };
    const { subject, html, text } = renderBillingEmail(
      { type, locale, businessName: `<b>"A" & B</b>`, planName: "Pro", amount: { value: 1500, currency: "eur" }, until: 1_800_000_000, billingUrl: "https://a.test/b", baseUrl: "https://a.test" },
      names,
    );
    expect(subject).not.toMatch(/[\r\n{}]/);
    expect(text).not.toMatch(/[{}]|undefined/);
    expect(html).not.toContain("<b>\"A\"");
    expect(html).not.toContain("undefined");
    expect(html).toContain("https://a.test/impressum");
    expect(html).toContain(`lang="${locale}"`);
  });
});
