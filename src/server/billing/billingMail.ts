import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderBillingEmail, type BillingMailContent, type BillingMailType } from "@/features/notifications/templates/billing";
import { getPublicBaseUrl } from "@/lib/config/publicBaseUrl";
import { getMessages } from "@/lib/i18n";
import { notify, serverAlert } from "@/server/monitoring/alerts";
import { loadOwner } from "@/server/notifications/bookingMail";
import { readMailConfig, sendWithResend, type MailConfig } from "@/server/notifications/resendProvider";
import { BillingError, fetchInvoice, fetchSubscription, type StripeConfig, type StripeEvent, type StripeInvoice } from "./stripe";

/**
 * E-mails to the owner about the business's own subscription, in addition to
 * whatever Stripe sends itself. Called by the webhook AFTER the subscription is
 * stored. Off until RESEND_API_KEY and BOOKING_EMAIL_FROM are set.
 *
 * The idempotency key is the Stripe event, so an event delivered twice sends
 * one e-mail. A temporary failure throws: the webhook answers 500 and Stripe
 * delivers the event again.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Plan {
  type: BillingMailType;
  subscriptionId: string;
  invoice?: StripeInvoice;
}

type Changed = { cancel_at_period_end?: boolean; cancel_at?: number | null; items?: { data?: { price?: { id?: string } }[] } };

/** Which e-mail an event calls for, or `null`. */
async function planMail(event: StripeEvent, config: StripeConfig, fetchImpl: typeof fetch): Promise<Plan | null> {
  const object = event.data.object;
  if (!object.id) return null;

  if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
    const invoice = await fetchInvoice(config, object.id, fetchImpl);
    if (!invoice.subscriptionId) return null;
    const mail = (type: BillingMailType): Plan => ({ type, subscriptionId: invoice.subscriptionId!, invoice });
    if (event.type === "invoice.paid") {
      if (invoice.amountPaid <= 0) return null;
      return mail(invoice.reason === "subscription_create" ? "started" : invoice.reason === "subscription_cycle" ? "renewed" : "invoice");
    }
    // The first payment fails in front of the owner, on Stripe's page. Later: the first attempt and the last one.
    if (invoice.paid || invoice.reason === "subscription_create") return null;
    return invoice.attempts <= 1 || invoice.nextAttempt === null ? mail("failed") : null;
  }

  if (event.type === "customer.subscription.deleted") return { type: "ended", subscriptionId: object.id };

  if (event.type === "customer.subscription.updated") {
    const before = event.data.previous_attributes as Changed | undefined;
    if (!before) return null;
    if ("cancel_at_period_end" in before || "cancel_at" in before) {
      const wasEnding = Boolean(before.cancel_at_period_end || before.cancel_at);
      const isEnding = Boolean(object.cancel_at_period_end || object.cancel_at);
      if (wasEnding !== isEnding) return { type: isEnding ? "canceled" : "resumed", subscriptionId: object.id };
    }
    // A renewal also touches `items` (the new period); only another price is another plan.
    const oldPrice = before.items?.data?.[0]?.price?.id;
    if (oldPrice && oldPrice !== object.items?.data?.[0]?.price?.id) return { type: "changed", subscriptionId: object.id };
  }
  return null;
}

/** `false` = nothing to send. Throws a `BillingError` when Stripe should deliver the event again. */
export async function sendBillingMail(
  event: StripeEvent,
  config: StripeConfig,
  db: SupabaseClient,
  mailConfig: MailConfig | null = readMailConfig(),
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!mailConfig || !event.id) return false;
  const plan = await planMail(event, config, fetchImpl);
  if (!plan) return false;

  const subscription = await fetchSubscription(config, plan.subscriptionId, fetchImpl);
  if (!subscription.workspaceId || !UUID.test(subscription.workspaceId)) return false;
  const { data, error } = await db.from("workspaces").select("slug,name").eq("id", subscription.workspaceId).maybeSingle();
  if (error) throw new BillingError("mail_load_failed");
  const workspace = data as { slug: string; name: string } | null;
  // Not here: another environment on the same Stripe account.
  if (!workspace) return false;
  const owner = await loadOwner(db, subscription.workspaceId);
  if (!owner) return false;

  const { billing } = getMessages(owner.locale);
  const base = getPublicBaseUrl().baseUrl;
  const { invoice } = plan;
  const content: BillingMailContent = {
    type: plan.type,
    locale: owner.locale,
    businessName: workspace.name,
    planName: subscription.planId ? billing.plans[subscription.planId].name : "LiveTermin",
    ...(invoice ? { amount: { value: plan.type === "failed" ? invoice.amountDue : invoice.amountPaid, currency: invoice.currency } } : {}),
    ...(invoice?.number ? { invoiceNumber: invoice.number } : {}),
    ...(invoice?.url ? { invoiceUrl: invoice.url } : {}),
    ...(plan.type === "canceled" && subscription.cancelAt ? { until: subscription.cancelAt } : {}),
    ...(plan.type !== "canceled" && !subscription.cancelScheduled && subscription.periodEnd ? { until: subscription.periodEnd } : {}),
    ...(base ? { baseUrl: base, billingUrl: `${base}/${workspace.slug}/settings/billing` } : {}),
  };
  const email = renderBillingEmail(content, { billing: billing.title, manage: billing.manage, resume: billing.resume });
  const failure = await sendWithResend(mailConfig, { to: owner.email, ...email }, `billing-${event.id}`, fetchImpl);
  if (!failure) return true;
  // A refused address or key will not get better by itself: tell the operator, don't make Stripe retry for days.
  if (/^mail_http_4(?!29)/.test(failure)) {
    console.error("[billing] mail:", failure);
    await notify(serverAlert(new Error(failure), "billing e-mail"));
    return false;
  }
  throw new BillingError(failure);
}
