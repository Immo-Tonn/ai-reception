import type { Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/i18n/format";
import type { RenderedEmail } from "./email";
import { mailLabels } from "./email";
import { mailLink, PROVIDER_URL, renderMailLayout } from "./layout";
import { escapeHtml, interpolate } from "./shared";

/** What happened to the business's own LiveTermin subscription. */
export type BillingMailType = "started" | "renewed" | "invoice" | "failed" | "canceled" | "resumed" | "changed" | "ended";

export interface BillingMailContent {
  type: BillingMailType;
  locale: Locale;
  businessName: string;
  /** "Start" / "Business" / "Pro" in the reader's language. */
  planName: string;
  /** Smallest currency unit, as Stripe reports it. */
  amount?: { value: number; currency: string };
  invoiceNumber?: string;
  /** Stripe's page of the invoice: view, download as PDF, pay. */
  invoiceUrl?: string;
  /** End of the paid period (or of the subscription), unix seconds. */
  until?: number;
  billingUrl?: string;
  baseUrl?: string;
}

interface Copy {
  subject: string;
  heading: string;
  intro: string;
  outro: string;
}

interface BillingLocale {
  plan: string;
  business: string;
  invoiceNo: string;
  nextPayment: string;
  worksUntil: string;
  openInvoice: string;
  pay: string;
  auto: string;
  copy: Record<BillingMailType, Copy>;
}

/* States only what happened. No promise of refunds and no tax wording: the invoice itself carries both. */
const texts: Record<Locale, BillingLocale> = {
  ru: {
    plan: "Тариф", business: "Бизнес", invoiceNo: "Номер счёта", nextPayment: "Следующая оплата", worksUntil: "Работает до",
    openInvoice: "Открыть счёт", pay: "Оплатить счёт",
    auto: "Это автоматическое письмо о подписке на LiveTermin.",
    copy: {
      started: { subject: "Оплата прошла: тариф «{plan}»", heading: "Спасибо, оплата прошла", intro: "Тариф «{plan}» для «{business}» подключён. Счёт можно открыть и скачать по кнопке ниже.", outro: "Подписка продлевается каждый месяц автоматически. Отменить её можно в любой момент в разделе «{billing}»." },
      renewed: { subject: "Подписка продлена: тариф «{plan}»", heading: "Подписка продлена", intro: "Мы получили оплату за следующий месяц тарифа «{plan}» для «{business}». Счёт можно открыть и скачать по кнопке ниже.", outro: "Управлять подпиской можно в разделе «{billing}»." },
      invoice: { subject: "Счёт от LiveTermin", heading: "Счёт оплачен", intro: "Мы получили оплату для «{business}». Счёт можно открыть и скачать по кнопке ниже.", outro: "Все счета хранятся в разделе «{billing}», кнопка «{manage}»." },
      failed: { subject: "Не удалось списать оплату", heading: "Не удалось списать оплату", intro: "Оплата тарифа «{plan}» для «{business}» не прошла. Возможно, закончился срок карты или на ней не хватило денег.", outro: "Оплатите счёт по кнопке выше или укажите другую карту в разделе «{billing}», кнопка «{manage}»." },
      canceled: { subject: "Подписка отменена", heading: "Подписка отменена", intro: "Вы отменили тариф «{plan}» для «{business}». Новых списаний не будет.", outro: "До этой даты тариф работает как раньше. Если передумаете, нажмите «{resume}» в разделе «{billing}»." },
      resumed: { subject: "Подписка снова активна", heading: "Подписка снова активна", intro: "Отмена снята: тариф «{plan}» для «{business}» продолжает работать.", outro: "Подписка снова продлевается каждый месяц автоматически." },
      changed: { subject: "Тариф изменён: «{plan}»", heading: "Тариф изменён", intro: "Для «{business}» теперь действует тариф «{plan}».", outro: "Если разница в цене изменила сумму, она будет указана в счёте." },
      ended: { subject: "Подписка закончилась", heading: "Подписка закончилась", intro: "Тариф «{plan}» для «{business}» больше не действует. Новых списаний не будет.", outro: "Выбрать тариф снова можно в любой момент в разделе «{billing}»." },
    },
  },
  uk: {
    plan: "Тариф", business: "Бізнес", invoiceNo: "Номер рахунку", nextPayment: "Наступна оплата", worksUntil: "Працює до",
    openInvoice: "Відкрити рахунок", pay: "Оплатити рахунок",
    auto: "Це автоматичний лист про підписку на LiveTermin.",
    copy: {
      started: { subject: "Оплату отримано: тариф «{plan}»", heading: "Дякуємо, оплату отримано", intro: "Тариф «{plan}» для «{business}» підключено. Рахунок можна відкрити й завантажити за кнопкою нижче.", outro: "Підписка подовжується щомісяця автоматично. Скасувати її можна будь-коли в розділі «{billing}»." },
      renewed: { subject: "Підписку подовжено: тариф «{plan}»", heading: "Підписку подовжено", intro: "Ми отримали оплату за наступний місяць тарифу «{plan}» для «{business}». Рахунок можна відкрити й завантажити за кнопкою нижче.", outro: "Керувати підпискою можна в розділі «{billing}»." },
      invoice: { subject: "Рахунок від LiveTermin", heading: "Рахунок оплачено", intro: "Ми отримали оплату для «{business}». Рахунок можна відкрити й завантажити за кнопкою нижче.", outro: "Усі рахунки зберігаються в розділі «{billing}», кнопка «{manage}»." },
      failed: { subject: "Не вдалося списати оплату", heading: "Не вдалося списати оплату", intro: "Оплата тарифу «{plan}» для «{business}» не пройшла. Можливо, закінчився термін дії картки або на ній не вистачило коштів.", outro: "Оплатіть рахунок за кнопкою вище або вкажіть іншу картку в розділі «{billing}», кнопка «{manage}»." },
      canceled: { subject: "Підписку скасовано", heading: "Підписку скасовано", intro: "Ви скасували тариф «{plan}» для «{business}». Нових списань не буде.", outro: "До цієї дати тариф працює як раніше. Якщо передумаєте, натисніть «{resume}» в розділі «{billing}»." },
      resumed: { subject: "Підписка знову активна", heading: "Підписка знову активна", intro: "Скасування знято: тариф «{plan}» для «{business}» працює далі.", outro: "Підписка знову подовжується щомісяця автоматично." },
      changed: { subject: "Тариф змінено: «{plan}»", heading: "Тариф змінено", intro: "Для «{business}» тепер діє тариф «{plan}».", outro: "Якщо різниця в ціні змінила суму, її буде вказано в рахунку." },
      ended: { subject: "Підписка закінчилася", heading: "Підписка закінчилася", intro: "Тариф «{plan}» для «{business}» більше не діє. Нових списань не буде.", outro: "Вибрати тариф знову можна будь-коли в розділі «{billing}»." },
    },
  },
  de: {
    plan: "Tarif", business: "Unternehmen", invoiceNo: "Rechnungsnummer", nextPayment: "Nächste Zahlung", worksUntil: "Gültig bis",
    openInvoice: "Rechnung öffnen", pay: "Rechnung bezahlen",
    auto: "Dies ist eine automatische E-Mail zu Ihrem LiveTermin-Abonnement.",
    copy: {
      started: { subject: "Zahlung erhalten: Tarif „{plan}“", heading: "Vielen Dank für Ihre Zahlung", intro: "Der Tarif „{plan}“ für „{business}“ ist jetzt aktiv. Über die Schaltfläche unten können Sie die Rechnung öffnen und herunterladen.", outro: "Das Abonnement verlängert sich automatisch jeden Monat. Sie können es jederzeit unter „{billing}“ kündigen." },
      renewed: { subject: "Abonnement verlängert: Tarif „{plan}“", heading: "Abonnement verlängert", intro: "Wir haben die Zahlung für den nächsten Monat des Tarifs „{plan}“ für „{business}“ erhalten. Über die Schaltfläche unten können Sie die Rechnung öffnen und herunterladen.", outro: "Ihr Abonnement verwalten Sie unter „{billing}“." },
      invoice: { subject: "Rechnung von LiveTermin", heading: "Rechnung bezahlt", intro: "Wir haben die Zahlung für „{business}“ erhalten. Über die Schaltfläche unten können Sie die Rechnung öffnen und herunterladen.", outro: "Alle Rechnungen finden Sie unter „{billing}“ über „{manage}“." },
      failed: { subject: "Zahlung fehlgeschlagen", heading: "Zahlung fehlgeschlagen", intro: "Die Zahlung für den Tarif „{plan}“ für „{business}“ konnte nicht abgebucht werden. Möglicherweise ist die Karte abgelaufen oder nicht ausreichend gedeckt.", outro: "Bezahlen Sie die Rechnung über die Schaltfläche oben oder hinterlegen Sie unter „{billing}“ über „{manage}“ eine andere Karte." },
      canceled: { subject: "Abonnement gekündigt", heading: "Abonnement gekündigt", intro: "Sie haben den Tarif „{plan}“ für „{business}“ gekündigt. Es wird nichts mehr abgebucht.", outro: "Bis zu diesem Datum nutzen Sie den Tarif wie gewohnt. Falls Sie es sich anders überlegen, klicken Sie unter „{billing}“ auf „{resume}“." },
      resumed: { subject: "Abonnement wieder aktiv", heading: "Abonnement wieder aktiv", intro: "Die Kündigung wurde zurückgenommen: Der Tarif „{plan}“ für „{business}“ läuft weiter.", outro: "Das Abonnement verlängert sich wieder automatisch jeden Monat." },
      changed: { subject: "Tarif geändert: „{plan}“", heading: "Tarif geändert", intro: "Für „{business}“ gilt jetzt der Tarif „{plan}“.", outro: "Falls sich dadurch der Betrag ändert, steht das auf der Rechnung." },
      ended: { subject: "Abonnement beendet", heading: "Abonnement beendet", intro: "Der Tarif „{plan}“ für „{business}“ ist nicht mehr aktiv. Es wird nichts mehr abgebucht.", outro: "Sie können jederzeit unter „{billing}“ wieder einen Tarif wählen." },
    },
  },
  en: {
    plan: "Plan", business: "Business", invoiceNo: "Invoice number", nextPayment: "Next payment", worksUntil: "Active until",
    openInvoice: "Open the invoice", pay: "Pay the invoice",
    auto: "This is an automated e-mail about your LiveTermin subscription.",
    copy: {
      started: { subject: "Payment received: {plan} plan", heading: "Thank you for your payment", intro: "The {plan} plan for {business} is now active. Use the button below to open and download the invoice.", outro: "The subscription renews automatically every month. You can cancel it at any time under “{billing}”." },
      renewed: { subject: "Subscription renewed: {plan} plan", heading: "Subscription renewed", intro: "We have received the payment for the next month of the {plan} plan for {business}. Use the button below to open and download the invoice.", outro: "You can manage your subscription under “{billing}”." },
      invoice: { subject: "Invoice from LiveTermin", heading: "Invoice paid", intro: "We have received the payment for {business}. Use the button below to open and download the invoice.", outro: "All invoices are under “{billing}”, button “{manage}”." },
      failed: { subject: "Payment failed", heading: "Payment failed", intro: "The payment for the {plan} plan for {business} did not go through. The card may have expired or had insufficient funds.", outro: "Pay the invoice with the button above, or add another card under “{billing}”, button “{manage}”." },
      canceled: { subject: "Subscription canceled", heading: "Subscription canceled", intro: "You have canceled the {plan} plan for {business}. There will be no further charges.", outro: "Until that date the plan works as before. If you change your mind, choose “{resume}” under “{billing}”." },
      resumed: { subject: "Subscription active again", heading: "Subscription active again", intro: "The cancellation has been withdrawn: the {plan} plan for {business} continues.", outro: "The subscription renews automatically every month again." },
      changed: { subject: "Plan changed: {plan}", heading: "Plan changed", intro: "{business} is now on the {plan} plan.", outro: "If this changes the amount, the invoice will show it." },
      ended: { subject: "Subscription ended", heading: "Subscription ended", intro: "The {plan} plan for {business} is no longer active. There will be no further charges.", outro: "You can choose a plan again at any time under “{billing}”." },
    },
  },
};

/** `names`: the button names on Settings -> Billing, from the app dictionary, so a renamed button renames itself here. */
export function renderBillingEmail(m: BillingMailContent, names: { billing: string; manage: string; resume: string }): RenderedEmail {
  const t = texts[m.locale];
  const labels = mailLabels(m.locale);
  const values = { plan: m.planName, business: m.businessName, ...names };
  const fill = (template: string) => interpolate(template, values);
  const { subject: subjectText, heading, intro, outro } = t.copy[m.type];

  const date = m.until ? formatDate(new Date(m.until * 1000), m.locale, { dateStyle: "long", timeZone: "Europe/Berlin" }) : null;
  const amount = m.amount
    ? new Intl.NumberFormat(m.locale, { style: "currency", currency: m.amount.currency.toUpperCase() }).format(m.amount.value / 100)
    : null;
  const planTitle = `${t.plan}: ${m.planName}`;
  const highlight =
    m.type === "canceled" && date
      ? { top: t.worksUntil, main: date }
      : amount
        ? { top: planTitle, main: amount }
        : { top: t.plan, main: m.planName, struck: m.type === "ended" };
  const renews = m.type === "started" || m.type === "renewed" || m.type === "resumed";
  const rows: [string, string][] = [
    [t.business, m.businessName],
    ...(m.type === "canceled" && date ? [[t.plan, m.planName] as [string, string]] : []),
    ...(m.invoiceNumber ? [[t.invoiceNo, m.invoiceNumber] as [string, string]] : []),
    ...(renews && date ? [[t.nextPayment, date] as [string, string]] : []),
  ];
  const button = m.invoiceUrl
    ? { label: m.type === "failed" ? t.pay : t.openInvoice, url: m.invoiceUrl }
    : m.billingUrl
      ? { label: names.billing, url: m.billingUrl }
      : null;

  const subject = fill(subjectText).replace(/[\r\n]+/g, " ").slice(0, 200);
  const e = escapeHtml;
  const extra = m.invoiceUrl && m.billingUrl ? `${mailLink(m.billingUrl, names.billing)}<br>` : "";
  const html = renderMailLayout({
    locale: m.locale,
    subject,
    preview: `${highlight.top} · ${highlight.main}`,
    heading,
    intro: fill(intro),
    highlight,
    rows,
    button,
    labels: { ...labels, auto: t.auto },
    outro: fill(outro),
    helpHtml: `<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:#474d5e">${extra}<b style="color:#232838">${e(labels.help)}</b><br>${e(labels.write)} ${mailLink(PROVIDER_URL, "labrity.com")}</p>`,
    sender: labels.team,
    baseUrl: m.baseUrl,
  });
  const text = [
    heading, "", fill(intro), "", `${highlight.top}: ${highlight.main}`, ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(button ? ["", `${button.label}: ${button.url}`] : []),
    ...(extra ? [`${names.billing}: ${m.billingUrl}`] : []),
    "", `${labels.next} ${fill(outro)}`, "", `${labels.help} ${labels.write} ${PROVIDER_URL}`, "", `${labels.regards},`, labels.team, "", "--",
    `LiveTermin — ${labels.by} Labrity, ${PROVIDER_URL}`,
    ...(m.baseUrl ? [`Impressum: ${m.baseUrl}/impressum`, `${labels.privacy}: ${m.baseUrl}/datenschutz`] : []),
    t.auto,
  ].join("\n");
  return { subject, html, text };
}
