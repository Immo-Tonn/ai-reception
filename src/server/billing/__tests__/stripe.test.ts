import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  BillingError,
  billingErrorCode,
  createCheckoutUrl,
  createPortalUrl,
  fetchCheckoutResult,
  fetchSubscription,
  findOrCreateCustomer,
  findWorkspaceSubscription,
  getStripeConfig,
  setCancelAtPeriodEnd,
  STRIPE_API_VERSION,
  StripeRequestError,
} from "../stripe";

type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

const config = { secretKey: "test-key", prices: { start: "price_s", business: "price_b", pro: "price_p" } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const sub = (status: string, price = "price_b") => ({ id: "sub_1", status, customer: "cus_1", items: { data: [{ price: { id: price } }] } });

describe("getStripeConfig", () => {
  const full = { STRIPE_SECRET_KEY: "k", STRIPE_PRICE_START: "a", STRIPE_PRICE_BUSINESS: "b", STRIPE_PRICE_PRO: "c" };

  it("needs the key and all three prices", () => {
    expect(getStripeConfig(full)?.prices).toEqual({ start: "a", business: "b", pro: "c" });
    expect(getStripeConfig({ ...full, STRIPE_PRICE_PRO: " " })).toBeNull();
    expect(getStripeConfig({})).toBeNull();
  });
});

describe("findWorkspaceSubscription", () => {
  it("searches by workspace metadata and maps the price to our plan", async () => {
    const fetchImpl = vi.fn<FetchImpl>(async () => json({ data: [sub("canceled", "price_s"), sub("active")] }));
    await expect(findWorkspaceSubscription(config, "w1", fetchImpl)).resolves.toEqual({ subscriptionId: "sub_1", customerId: "cus_1", planId: "business" });
    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.pathname).toBe("/v1/subscriptions/search");
    expect(url.searchParams.get("query")).toBe("metadata['workspace_id']:'w1'");
    expect(fetchImpl.mock.calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer test-key", "Stripe-Version": STRIPE_API_VERSION });
  });

  it("treats a past-due subscription as occupying, canceled and incomplete as free", async () => {
    await expect(findWorkspaceSubscription(config, "w1", async () => json({ data: [sub("past_due")] }))).resolves.not.toBeNull();
    await expect(findWorkspaceSubscription(config, "w1", async () => json({ data: [sub("canceled"), sub("incomplete")] }))).resolves.toBeNull();
  });

  it("keeps a subscription on an unknown price, without naming a plan", async () => {
    await expect(findWorkspaceSubscription(config, "w1", async () => json({ data: [sub("active", "price_other")] }))).resolves.toEqual({
      subscriptionId: "sub_1",
      customerId: "cus_1",
      planId: null,
    });
  });

  it("escapes quotes so a value cannot change the search query", async () => {
    const fetchImpl = vi.fn<FetchImpl>(async () => json({ data: [] }));
    await findWorkspaceSubscription(config, "a'b", fetchImpl);
    expect(new URL(fetchImpl.mock.calls[0][0]).searchParams.get("query")).toBe("metadata['workspace_id']:'a\\'b'");
  });
});

const checkout = (planId: "start" | "business" | "pro", over: { successUrl?: string } = {}) => ({
  planId,
  workspaceId: "w1",
  customerId: "cus_1",
  successUrl: "https://a/ok",
  cancelUrl: "https://a/no",
  ...over,
});
const keyOf = (fetchImpl: { mock: { calls: [string, RequestInit?][] } }, call = 0) => (fetchImpl.mock.calls[call][1]?.headers as Record<string, string>)["Idempotency-Key"];

/** Stripe as `createCheckoutUrl` sees it: earlier payment pages, subscriptions, and a new page on creation. */
const stripeWith = (sessions: object[] = [], subscriptions: string[] = []) =>
  vi.fn<FetchImpl>(async (url, init) => {
    if (init?.method === "POST") return json(url.endsWith("/expire") ? { id: "cs" } : { url: "https://checkout.stripe.com/c/new" });
    return json({ data: url.includes("/subscriptions") ? subscriptions.map((status) => sub(status)) : sessions });
  });
const openPage = (price: string, over: object = {}) => ({ id: `cs_${price}`, status: "open", url: `https://checkout.stripe.com/c/${price}`, success_url: "https://a/ok", metadata: { price_id: price }, ...over });
const posts = (fetchImpl: ReturnType<typeof stripeWith>) => fetchImpl.mock.calls.flatMap(([url, init], call) => (init?.method === "POST" ? [{ path: new URL(url).pathname, call }] : []));
const createKey = async (fetchImpl: ReturnType<typeof stripeWith>, plan: "start" | "pro", at: number) => {
  await createCheckoutUrl(config, checkout(plan), fetchImpl, at);
  return keyOf(fetchImpl, posts(fetchImpl).at(-1)!.call);
};

describe("createCheckoutUrl", () => {
  it("creates a subscription session for the plan's price, tagged with the workspace", async () => {
    const fetchImpl = stripeWith();
    await expect(createCheckoutUrl(config, checkout("pro"), fetchImpl)).resolves.toBe("https://checkout.stripe.com/c/new");
    expect(posts(fetchImpl).map(({ path }) => path)).toEqual(["/v1/checkout/sessions"]);
    const body = new URLSearchParams(fetchImpl.mock.calls[posts(fetchImpl)[0].call][1]?.body as string);
    expect(body.get("mode")).toBe("subscription");
    expect(body.get("line_items[0][price]")).toBe("price_p");
    expect(body.get("subscription_data[metadata][workspace_id]")).toBe("w1");
    expect(body.get("success_url")).toBe("https://a/ok");
    expect(body.get("customer")).toBe("cus_1");
  });

  it("reports Stripe's error code without the key", async () => {
    const failing = async () => json({ error: { type: "invalid_request_error", code: "resource_missing" } }, 400);
    const error = await createCheckoutUrl(config, checkout("start"), failing).catch((e) => e);
    expect(error).toBeInstanceOf(StripeRequestError);
    expect(error.code).toBe("stripe_400_resource_missing");
    expect(error.message).not.toContain("test-key");
  });

  it("reuses the open page of the same plan", async () => {
    const fetchImpl = stripeWith([openPage("price_p")]);
    await expect(createCheckoutUrl(config, checkout("pro"), fetchImpl)).resolves.toBe("https://checkout.stripe.com/c/price_p");
    expect(posts(fetchImpl)).toEqual([]);
  });

  it("closes the open page of another plan, so only one can be paid", async () => {
    const fetchImpl = stripeWith([openPage("price_s"), openPage("price_b", { status: "expired" })]);
    await expect(createCheckoutUrl(config, checkout("pro"), fetchImpl)).resolves.toBe("https://checkout.stripe.com/c/new");
    expect(posts(fetchImpl).map(({ path }) => path)).toEqual(["/v1/checkout/sessions/cs_price_s/expire", "/v1/checkout/sessions"]);
  });

  it("opens no second page when the other one cannot be closed (it is being paid)", async () => {
    const usual = stripeWith([openPage("price_s")]);
    const fetchImpl = vi.fn<FetchImpl>(async (url, init) => (url.endsWith("/expire") ? json({ error: { type: "invalid_request_error" } }, 400) : usual(url, init)));
    await expect(createCheckoutUrl(config, checkout("pro"), fetchImpl)).rejects.toBeInstanceOf(StripeRequestError);
    expect(posts(fetchImpl).map(({ path }) => path)).toEqual(["/v1/checkout/sessions/cs_price_s/expire"]);
  });

  it.each(["active", "trialing", "past_due", "unpaid"])("sells nothing while a subscription is %s", async (status) => {
    const fetchImpl = stripeWith([], [status]);
    await expect(createCheckoutUrl(config, checkout("pro"), fetchImpl)).resolves.toBeNull();
    expect(posts(fetchImpl)).toEqual([]);
  });

  it("sells the same plan again once the subscription has ended", async () => {
    const paid = openPage("price_p", { status: "complete", url: null });
    await expect(createCheckoutUrl(config, checkout("pro"), stripeWith([paid], ["canceled"]))).resolves.toBe("https://checkout.stripe.com/c/new");
  });

  it("gives simultaneous clicks one key, whatever the plan, and a new one after each page", async () => {
    const at = 1_800_000_000_000;
    const first = await createKey(stripeWith(), "pro", at);
    expect(await createKey(stripeWith(), "start", at + 1000)).toBe(first);
    expect(await createKey(stripeWith([openPage("price_p", { status: "complete" })]), "pro", at)).not.toBe(first);
    expect(await createKey(stripeWith(), "pro", at + 60_000)).not.toBe(first);
  });

  it("reports a network failure as an error", async () => {
    const offline = async () => {
      throw new TypeError("fetch failed");
    };
    await expect(createCheckoutUrl(config, checkout("start"), offline)).rejects.toBeInstanceOf(StripeRequestError);
  });
});

describe("fetchCheckoutResult", () => {
  const paid = { status: "complete", client_reference_id: "w1", subscription: "sub_1" };
  const stripe = (session: object, status = "active") => vi.fn<FetchImpl>(async (url) => json(url.includes("/checkout/") ? session : sub(status)));

  it("returns the subscription just paid for", async () => {
    await expect(fetchCheckoutResult(config, "cs_test_1", "w1", stripe(paid))).resolves.toMatchObject({ subscriptionId: "sub_1", planId: "business" });
  });

  it("says when the payment is still being processed", async () => {
    await expect(fetchCheckoutResult(config, "cs_test_1", "w1", stripe(paid, "incomplete"))).resolves.toBe("pending");
    await expect(fetchCheckoutResult(config, "cs_test_1", "w1", stripe({ ...paid, subscription: null }))).resolves.toBe("pending");
  });

  it("ignores another workspace's page, an unpaid one and an ended subscription", async () => {
    await expect(fetchCheckoutResult(config, "cs_test_1", "w2", stripe(paid))).resolves.toBeNull();
    await expect(fetchCheckoutResult(config, "cs_test_1", "w1", stripe({ ...paid, status: "open" }))).resolves.toBeNull();
    await expect(fetchCheckoutResult(config, "cs_test_1", "w1", stripe(paid, "canceled"))).resolves.toBeNull();
  });

  it("never sends a malformed id to Stripe", async () => {
    const fetchImpl = stripe(paid);
    for (const id of ["", "sub_1", "cs_1/../../customers", "cs_1?x=1"]) await expect(fetchCheckoutResult(config, id, "w1", fetchImpl)).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("findOrCreateCustomer", () => {
  it("reuses the workspace's customer found by its metadata", async () => {
    const fetchImpl = vi.fn<FetchImpl>(async () => json({ data: [{ id: "cus_9" }] }));
    await expect(findOrCreateCustomer(config, "w1", fetchImpl)).resolves.toBe("cus_9");
    expect(new URL(fetchImpl.mock.calls[0][0]).pathname).toBe("/v1/customers/search");
    expect(new URL(fetchImpl.mock.calls[0][0]).searchParams.get("query")).toBe("metadata['workspace_id']:'w1'");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("creates one with a per-workspace idempotency key when there is none", async () => {
    const fetchImpl = vi.fn<FetchImpl>(async (url) => json(url.includes("/search") ? { data: [] } : { id: "cus_new" }));
    await expect(findOrCreateCustomer(config, "w1", fetchImpl)).resolves.toBe("cus_new");
    expect(fetchImpl.mock.calls[1][0]).toBe("https://api.stripe.com/v1/customers");
    expect(fetchImpl.mock.calls[1][1]?.body).toBe("metadata%5Bworkspace_id%5D=w1");
    expect(keyOf(fetchImpl, 1)).toBe("customer-w1");
  });
});

describe("billingErrorCode", () => {
  it("logs only a code, never an error's message", () => {
    expect(billingErrorCode(new StripeRequestError(401, "api_key_invalid"))).toBe("stripe_401_api_key_invalid");
    expect(billingErrorCode(new StripeRequestError("network"))).toBe("stripe_network");
    expect(billingErrorCode(new BillingError("db_42P01"))).toBe("db_42P01");
    expect(billingErrorCode(new Error("customer jane@example.com not found"))).toBe("unknown");
    expect(billingErrorCode(new BillingError("bad code with spaces"))).toBe("unknown");
  });
});

describe("createPortalUrl", () => {
  it("opens the portal for the customer", async () => {
    const fetchImpl = vi.fn<FetchImpl>(async () => json({ url: "https://billing.stripe.com/p/1" }));
    await expect(createPortalUrl(config, { customerId: "cus_1", returnUrl: "https://a/back" }, fetchImpl)).resolves.toBe("https://billing.stripe.com/p/1");
    expect(new URLSearchParams(fetchImpl.mock.calls[0][1]?.body as string).get("customer")).toBe("cus_1");
  });
});

describe("cancellation", () => {
  it("schedules the end at period close, and takes it back", async () => {
    const fetchImpl = vi.fn<FetchImpl>(async () => json({ id: "sub_1" }));
    await setCancelAtPeriodEnd(config, "sub_1", true, fetchImpl);
    await setCancelAtPeriodEnd(config, "sub_1", false, fetchImpl);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.stripe.com/v1/subscriptions/sub_1");
    expect(fetchImpl.mock.calls[0][1]?.method).toBe("POST");
    expect(fetchImpl.mock.calls[0][1]?.body).toBe("cancel_at_period_end=true");
    expect(fetchImpl.mock.calls[1][1]?.body).toBe("cancel_at_period_end=false");
  });

  it.each([
    ["cancel_at", { cancel_at_period_end: true, cancel_at: 1000 }],
    ["the subscription's period end (older API versions)", { cancel_at_period_end: true, current_period_end: 1000 }],
  ])("reads the end date from %s", async (_name, fields) => {
    const state = await fetchSubscription(config, "sub_1", async () => json({ ...sub("active"), ...fields }));
    expect(state).toMatchObject({ cancelScheduled: true, cancelAt: 1000 });
  });

  it("reads the end date from the item's period end (newer API versions)", async () => {
    const body = { ...sub("active"), cancel_at_period_end: true, items: { data: [{ price: { id: "price_b" }, current_period_end: 2000 }] } };
    await expect(fetchSubscription(config, "sub_1", async () => json(body))).resolves.toMatchObject({ cancelScheduled: true, cancelAt: 2000 });
  });

  it("reports no end date for a subscription that keeps renewing", async () => {
    const body = { ...sub("active"), cancel_at_period_end: false, cancel_at: null, current_period_end: 1000 };
    await expect(fetchSubscription(config, "sub_1", async () => json(body))).resolves.toMatchObject({ cancelScheduled: false, cancelAt: null });
  });
});
