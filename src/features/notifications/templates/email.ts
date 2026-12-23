import type { Locale } from "@/lib/i18n";
import type { NotificationAudience, NotificationEvent, NotificationEventType } from "../types";
import { mailLink, PROVIDER_URL, renderMailLayout } from "./layout";
import { escapeHtml, formatBookingDate, interpolate, resolveLocale } from "./shared";

interface EventCopy {
  subject: string;
  heading: string;
  intro: string;
  outro: string;
}

interface LocaleCopy {
  labels: {
    business: string; client: string; service: string; date: string; time: string; staff: string;
    status: string; awaiting: string; before: string; series: string; seriesFirst: string;
    openCalendar: string; bookAgain: string; privacy: string; auto: string; autoClient: string;
    tagline: string; next: string; contacts: string; address: string; phone: string; email: string;
    help: string; write: string; regards: string; team: string; by: string;
  };
  client: Record<NotificationEventType, EventCopy>;
  /** The business is told only what a client did online. */
  owner: Record<"BOOKING_REQUESTED" | "BOOKING_CONFIRMED" | "BOOKING_RESCHEDULED" | "BOOKING_CANCELLED", EventCopy>;
}

/*
 * Wording is deliberately conservative: it states what happened and the
 * appointment details, and promises nothing the product doesn't do yet
 * (no "we'll remind you"). BOOKING_REMINDER is template foundation only —
 * nothing emits it until a scheduler exists.
 */
const copy: Record<Locale, LocaleCopy> = {
  en: {
    labels: {
      business: "Business", client: "Client", service: "Service", date: "Date", time: "Time", staff: "Staff",
      status: "Status", awaiting: "Awaiting confirmation", before: "Before", series: "Recurring", seriesFirst: "First appointment of the series",
      openCalendar: "Open in the calendar", bookAgain: "Book a new appointment", privacy: "Privacy policy",
      auto: "This is an automated e-mail about an appointment on LiveTermin.",
      autoClient: "This is an automated e-mail. It was sent because this address was given for the appointment.",
      tagline: "Online appointment booking", next: "Good to know.", contacts: "Contact details", address: "Address", phone: "Phone", email: "E-mail",
      help: "Need help?", write: "Contact:", regards: "Kind regards", team: "The LiveTermin team", by: "developed by",
    },
    client: {
      BOOKING_REQUESTED: {
        subject: "Request received — {business}",
        heading: "Your request has been received",
        intro: "Hello {name}, {business} has received your booking request. The appointment is only fixed once the business confirms it.",
        outro: "You will get another e-mail as soon as {business} confirms or declines.",
      },
      BOOKING_CONFIRMED: {
        subject: "Booking confirmed — {business}",
        heading: "Booking confirmed",
        intro: "Hello {name}, your appointment with {business} is confirmed. Here are the details.",
        outro: "If your plans change, please contact {business}.",
      },
      BOOKING_RESCHEDULED: {
        subject: "Booking rescheduled — {business}",
        heading: "Booking rescheduled",
        intro: "Hello {name}, your appointment with {business} has been moved. Here are the new details.",
        outro: "If your plans change, please contact {business}.",
      },
      BOOKING_CANCELLED: {
        subject: "Booking cancelled — {business}",
        heading: "Booking cancelled",
        intro: "Hello {name}, your appointment with {business} has been cancelled. It was planned for this time.",
        outro: "You are welcome to book a new appointment at any time.",
      },
      BOOKING_REMINDER: {
        subject: "Appointment reminder — {business}",
        heading: "Appointment reminder",
        intro: "Hello {name}, this is a reminder of your upcoming appointment with {business}.",
        outro: "If your plans change, please contact {business}.",
      },
    },
    owner: {
      BOOKING_REQUESTED: { subject: "New booking request: {date}, {time}", heading: "New booking request", intro: "A client would like to book an appointment. Please confirm or decline it in the calendar.", outro: "The client is waiting for your answer." },
      BOOKING_CONFIRMED: { subject: "New booking: {date}, {time}", heading: "New booking", intro: "A client has booked an appointment online. It is already confirmed.", outro: "You do not need to do anything." },
      BOOKING_RESCHEDULED: { subject: "Client moved a booking: {date}, {time}", heading: "A client moved their booking", intro: "Here are the new details.", outro: "Your calendar is already up to date." },
      BOOKING_CANCELLED: { subject: "Client cancelled: {date}, {time}", heading: "A client cancelled their booking", intro: "This time is free again.", outro: "Your calendar is already up to date." },
    },
  },
  de: {
    labels: {
      business: "Unternehmen", client: "Kunde", service: "Leistung", date: "Datum", time: "Uhrzeit", staff: "Mitarbeiter",
      status: "Status", awaiting: "Wartet auf Bestätigung", before: "Vorher", series: "Regelmäßig", seriesFirst: "Erster Termin der Serie",
      openCalendar: "Im Kalender öffnen", bookAgain: "Neuen Termin buchen", privacy: "Datenschutz",
      auto: "Dies ist eine automatische E-Mail zu einem Termin bei LiveTermin.",
      autoClient: "Dies ist eine automatische E-Mail. Sie wurde versendet, weil diese Adresse für den Termin angegeben wurde.",
      tagline: "Online-Terminbuchung", next: "Gut zu wissen.", contacts: "Kontaktdaten", address: "Adresse", phone: "Telefon", email: "E-Mail",
      help: "Brauchen Sie Hilfe?", write: "Kontakt:", regards: "Mit freundlichen Grüßen", team: "Ihr LiveTermin-Team", by: "entwickelt von",
    },
    client: {
      BOOKING_REQUESTED: {
        subject: "Anfrage erhalten — {business}",
        heading: "Ihre Anfrage ist eingegangen",
        intro: "Guten Tag {name}, {business} hat Ihre Terminanfrage erhalten. Der Termin steht erst fest, wenn das Unternehmen ihn bestätigt.",
        outro: "Sie erhalten eine weitere E-Mail, sobald {business} den Termin bestätigt oder ablehnt.",
      },
      BOOKING_CONFIRMED: {
        subject: "Termin bestätigt — {business}",
        heading: "Termin bestätigt",
        intro: "Guten Tag {name}, Ihr Termin bei {business} ist bestätigt. Hier sind die Details.",
        outro: "Falls sich Ihre Pläne ändern, wenden Sie sich bitte an {business}.",
      },
      BOOKING_RESCHEDULED: {
        subject: "Termin verschoben — {business}",
        heading: "Termin verschoben",
        intro: "Guten Tag {name}, Ihr Termin bei {business} wurde verschoben. Hier sind die neuen Details.",
        outro: "Falls sich Ihre Pläne ändern, wenden Sie sich bitte an {business}.",
      },
      BOOKING_CANCELLED: {
        subject: "Termin storniert — {business}",
        heading: "Termin storniert",
        intro: "Guten Tag {name}, Ihr Termin bei {business} wurde storniert. Er war für diese Zeit geplant.",
        outro: "Sie können jederzeit einen neuen Termin buchen.",
      },
      BOOKING_REMINDER: {
        subject: "Terminerinnerung — {business}",
        heading: "Terminerinnerung",
        intro: "Guten Tag {name}, dies ist eine Erinnerung an Ihren bevorstehenden Termin bei {business}.",
        outro: "Falls sich Ihre Pläne ändern, wenden Sie sich bitte an {business}.",
      },
    },
    owner: {
      BOOKING_REQUESTED: { subject: "Neue Terminanfrage: {date}, {time}", heading: "Neue Terminanfrage", intro: "Ein Kunde möchte einen Termin buchen. Bitte bestätigen oder lehnen Sie ihn im Kalender ab.", outro: "Der Kunde wartet auf Ihre Antwort." },
      BOOKING_CONFIRMED: { subject: "Neuer Termin: {date}, {time}", heading: "Neuer Termin", intro: "Ein Kunde hat online einen Termin gebucht. Er ist bereits bestätigt.", outro: "Sie müssen nichts weiter tun." },
      BOOKING_RESCHEDULED: { subject: "Kunde hat verschoben: {date}, {time}", heading: "Ein Kunde hat seinen Termin verschoben", intro: "Hier sind die neuen Details.", outro: "Ihr Kalender ist bereits aktualisiert." },
      BOOKING_CANCELLED: { subject: "Kunde hat storniert: {date}, {time}", heading: "Ein Kunde hat seinen Termin storniert", intro: "Diese Zeit ist wieder frei.", outro: "Ihr Kalender ist bereits aktualisiert." },
    },
  },
  uk: {
    labels: {
      business: "Бізнес", client: "Клієнт", service: "Послуга", date: "Дата", time: "Час", staff: "Спеціаліст",
      status: "Статус", awaiting: "Очікує підтвердження", before: "Було", series: "Регулярно", seriesFirst: "Перший запис серії",
      openCalendar: "Відкрити в календарі", bookAgain: "Записатися знову", privacy: "Конфіденційність",
      auto: "Це автоматичний лист про запис у LiveTermin.",
      autoClient: "Це автоматичний лист: його надіслано, тому що цю адресу вказали для запису.",
      tagline: "Онлайн-запис", next: "Зверніть увагу.", contacts: "Контакти", address: "Адреса", phone: "Телефон", email: "Пошта",
      help: "Потрібна допомога?", write: "Контакти:", regards: "З повагою", team: "команда LiveTermin", by: "розробка",
    },
    client: {
      BOOKING_REQUESTED: {
        subject: "Запит отримано — {business}",
        heading: "Ваш запит отримано",
        intro: "Добрий день, {name}! Ваш запит на запис до {business} надіслано. Запис стане остаточним після підтвердження.",
        outro: "Ви отримаєте ще один лист, щойно запис підтвердять або відхилять.",
      },
      BOOKING_CONFIRMED: {
        subject: "Запис підтверджено — {business}",
        heading: "Запис підтверджено",
        intro: "Добрий день, {name}! Ваш запис до {business} підтверджено. Ось деталі.",
        outro: "Якщо ваші плани зміняться, зверніться до {business}.",
      },
      BOOKING_RESCHEDULED: {
        subject: "Запис перенесено — {business}",
        heading: "Запис перенесено",
        intro: "Добрий день, {name}! Ваш запис до {business} перенесено. Ось нові деталі.",
        outro: "Якщо ваші плани зміняться, зверніться до {business}.",
      },
      BOOKING_CANCELLED: {
        subject: "Запис скасовано — {business}",
        heading: "Запис скасовано",
        intro: "Добрий день, {name}! Ваш запис до {business} скасовано. Він був призначений на цей час.",
        outro: "Ви можете записатися знову будь-коли.",
      },
      BOOKING_REMINDER: {
        subject: "Нагадування про запис — {business}",
        heading: "Нагадування про запис",
        intro: "Добрий день, {name}! Нагадуємо про ваш найближчий запис до {business}.",
        outro: "Якщо ваші плани зміняться, зверніться до {business}.",
      },
    },
    owner: {
      BOOKING_REQUESTED: { subject: "Новий запит на запис: {date}, {time}", heading: "Новий запит на запис", intro: "Клієнт хоче записатися. Підтвердьте або відхиліть запис у календарі.", outro: "Клієнт чекає на вашу відповідь." },
      BOOKING_CONFIRMED: { subject: "Новий запис: {date}, {time}", heading: "Новий запис", intro: "Клієнт записався онлайн. Запис уже підтверджено.", outro: "Вам нічого не потрібно робити." },
      BOOKING_RESCHEDULED: { subject: "Клієнт переніс запис: {date}, {time}", heading: "Клієнт переніс запис", intro: "Ось нові деталі.", outro: "Ваш календар уже оновлено." },
      BOOKING_CANCELLED: { subject: "Клієнт скасував запис: {date}, {time}", heading: "Клієнт скасував запис", intro: "Цей час знову вільний.", outro: "Ваш календар уже оновлено." },
    },
  },
  ru: {
    labels: {
      business: "Бизнес", client: "Клиент", service: "Услуга", date: "Дата", time: "Время", staff: "Специалист",
      status: "Статус", awaiting: "Ожидает подтверждения", before: "Было", series: "Регулярно", seriesFirst: "Первая запись серии",
      openCalendar: "Открыть в календаре", bookAgain: "Записаться снова", privacy: "Конфиденциальность",
      auto: "Это автоматическое письмо о записи в LiveTermin.",
      autoClient: "Это автоматическое письмо: оно отправлено, потому что этот адрес указали для записи.",
      tagline: "Онлайн-запись", next: "Обратите внимание.", contacts: "Контакты", address: "Адрес", phone: "Телефон", email: "Почта",
      help: "Нужна помощь?", write: "Контакты:", regards: "С уважением", team: "команда LiveTermin", by: "разработка",
    },
    client: {
      BOOKING_REQUESTED: {
        subject: "Заявка получена — {business}",
        heading: "Ваша заявка получена",
        intro: "Здравствуйте, {name}! Ваша заявка на запись в {business} отправлена. Запись станет окончательной после подтверждения.",
        outro: "Вы получите ещё одно письмо, как только запись подтвердят или отклонят.",
      },
      BOOKING_CONFIRMED: {
        subject: "Запись подтверждена — {business}",
        heading: "Запись подтверждена",
        intro: "Здравствуйте, {name}! Ваша запись в {business} подтверждена. Вот детали.",
        outro: "Если ваши планы изменятся, свяжитесь с {business}.",
      },
      BOOKING_RESCHEDULED: {
        subject: "Запись перенесена — {business}",
        heading: "Запись перенесена",
        intro: "Здравствуйте, {name}! Ваша запись в {business} перенесена. Вот новые детали.",
        outro: "Если ваши планы изменятся, свяжитесь с {business}.",
      },
      BOOKING_CANCELLED: {
        subject: "Запись отменена — {business}",
        heading: "Запись отменена",
        intro: "Здравствуйте, {name}! Ваша запись в {business} отменена. Она была назначена на это время.",
        outro: "Вы можете записаться снова в любое время.",
      },
      BOOKING_REMINDER: {
        subject: "Напоминание о записи — {business}",
        heading: "Напоминание о записи",
        intro: "Здравствуйте, {name}! Напоминаем о вашей ближайшей записи в {business}.",
        outro: "Если ваши планы изменятся, свяжитесь с {business}.",
      },
    },
    owner: {
      BOOKING_REQUESTED: { subject: "Новая заявка на запись: {date}, {time}", heading: "Новая заявка на запись", intro: "Клиент хочет записаться. Подтвердите или отклоните запись в календаре.", outro: "Клиент ждёт вашего ответа." },
      BOOKING_CONFIRMED: { subject: "Новая запись: {date}, {time}", heading: "Новая запись", intro: "Клиент записался онлайн. Запись уже подтверждена.", outro: "Вам ничего не нужно делать." },
      BOOKING_RESCHEDULED: { subject: "Клиент перенёс запись: {date}, {time}", heading: "Клиент перенёс запись", intro: "Вот новые детали.", outro: "Ваш календарь уже обновлён." },
      BOOKING_CANCELLED: { subject: "Клиент отменил запись: {date}, {time}", heading: "Клиент отменил запись", intro: "Это время снова свободно.", outro: "Ваш календарь уже обновлён." },
    },
  },
};

/** Words every LiveTermin e-mail shares (greeting, footer, help). */
export const mailLabels = (locale: Locale) => copy[locale].labels;

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function pickCopy(locale: Locale, type: NotificationEventType, audience: NotificationAudience): EventCopy {
  if (audience === "business" && type !== "BOOKING_REMINDER") return copy[locale].owner[type];
  return copy[locale].client[type];
}

/** Moved, but the business has to confirm the new time: the closing line says so. */
function pickOutro(locale: Locale, event: NotificationEvent, audience: NotificationAudience): string {
  const type = event.type === "BOOKING_RESCHEDULED" && event.payload.awaitingConfirmation ? "BOOKING_REQUESTED" : event.type;
  return pickCopy(locale, type, audience).outro;
}

export function renderEmail(event: NotificationEvent): RenderedEmail {
  const locale = resolveLocale(event.locale);
  const audience = event.audience ?? "client";
  const { labels } = copy[locale];
  const eventCopy = pickCopy(locale, event.type, audience);
  const p = event.payload;
  const values = {
    business: p.businessName,
    name: p.clientName,
    date: formatBookingDate(p.date, locale, "medium"),
    time: p.time,
  };
  // No usable name: "Hello, ..." instead of "Hello , ...".
  const fill = (template: string) => interpolate(p.clientName ? template : template.replace(/,? \{name\}/, ""), values);

  const fullDate = formatBookingDate(p.date, locale, "full");
  const cancelled = event.type === "BOOKING_CANCELLED";
  const statusLine = p.awaitingConfirmation && !cancelled ? labels.awaiting : "";
  const rows: [string, string][] = [
    audience === "business" ? [labels.client, p.clientName || "—"] : [labels.business, p.businessName],
    [labels.service, p.serviceName],
    // A one-person business: its own name again would say nothing.
    ...(p.staffName && p.staffName !== "—" && p.staffName !== p.businessName ? [[labels.staff, p.staffName] as [string, string]] : []),
    ...(p.previous
      ? [[labels.before, `${formatBookingDate(p.previous.date, locale, "medium")}, ${p.previous.time}`] as [string, string]]
      : []),
    ...(p.recurring ? [[labels.series, labels.seriesFirst] as [string, string]] : []),
  ];

  const intro = fill(eventCopy.intro);
  const outro = fill(pickOutro(locale, event, audience));
  // A header must stay one line.
  const subject = fill(eventCopy.subject).replace(/[\r\n]+/g, " ").slice(0, 200);
  const preview = `${fullDate}, ${p.time} · ${p.serviceName}`;

  // The client gets the contact details of the business, the business those of LiveTermin.
  const contacts: { label: string; value: string; href?: string }[] =
    audience === "client"
      ? [
          ...(p.businessAddress ? [{ label: labels.address, value: p.businessAddress }] : []),
          ...(p.businessPhone ? [{ label: labels.phone, value: p.businessPhone, href: `tel:${p.businessPhone.replace(/[^\d+]/g, "")}` }] : []),
          ...(p.businessEmail ? [{ label: labels.email, value: p.businessEmail, href: `mailto:${encodeURI(p.businessEmail)}` }] : []),
        ]
      : [];
  const sender = audience === "client" ? p.businessName : labels.team;
  const auto = audience === "client" ? labels.autoClient : labels.auto;

  const button =
    p.actionUrl && audience === "business"
      ? { label: labels.openCalendar, url: p.actionUrl }
      : p.actionUrl && cancelled
        ? { label: labels.bookAgain, url: p.actionUrl }
        : null;

  const text = [
    eventCopy.heading,
    "",
    intro,
    "",
    `${labels.date}: ${fullDate}`,
    `${labels.time}: ${p.time}`,
    ...(statusLine ? [`${labels.status}: ${statusLine}`] : []),
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(button ? ["", `${button.label}: ${button.url}`] : []),
    "",
    `${labels.next} ${outro}`,
    "",
    ...(audience === "business"
      ? [`${labels.help} ${labels.write} ${PROVIDER_URL}`]
      : contacts.length
        ? [`${labels.contacts}: ${p.businessName}`, ...contacts.map((c) => `${c.label}: ${c.value}`)]
        : []),
    "",
    `${labels.regards},`,
    sender,
    "",
    "--",
    `LiveTermin — ${labels.by} Labrity, ${PROVIDER_URL}`,
    ...(p.baseUrl ? [`Impressum: ${p.baseUrl}/impressum`, `${labels.privacy}: ${p.baseUrl}/datenschutz`] : []),
    auto,
  ].join("\n");

  const e = escapeHtml;
  const helpHtml =
    audience === "business"
      ? `<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:#474d5e"><b style="color:#232838">${e(labels.help)}</b><br>${e(labels.write)} ${mailLink(PROVIDER_URL, "labrity.com")}</p>`
      : contacts.length
        ? `<p style="margin:22px 0 0;font-size:15px;line-height:1.7;color:#474d5e"><b style="color:#232838">${e(labels.contacts)}: ${e(p.businessName)}</b>${contacts
            .map((c) => `<br>${e(c.label)}: ${c.href ? mailLink(c.href, c.value) : e(c.value)}`)
            .join("")}</p>`
        : "";

  const html = renderMailLayout({
    locale,
    subject,
    preview,
    heading: eventCopy.heading,
    intro,
    highlight: { top: fullDate, main: p.time, note: statusLine, struck: cancelled },
    rows,
    button,
    labels: { ...labels, auto },
    outro,
    helpHtml,
    sender,
    baseUrl: p.baseUrl,
  });

  return { subject, text, html };
}
