import type { Locale } from "@/lib/i18n";
import type { Audience, TopicId } from "./guides";

type HelpTexts = {
  /** First screen: which guide to open. */
  choose: { question: string } & Record<Audience, string>;
  linkHint: string;
  stepLabel: string;
  other: Record<Audience, string>;
  pages: Record<Audience, { title: string; intro: string }>;
  topics: Record<TopicId, { title: string; steps: string[] }>;
};

/** Names in {braces} are taken from the app's own dictionary (see `fillLabels`). */
export const helpTexts: Record<Locale, HelpTexts> = {
  ru: {
    choose: { question: "Выберите, кто вы", client: "Я клиент и хочу записаться", business: "У меня бизнес" },
    linkHint: "Пошаговые инструкции с картинками",
    stepLabel: "Шаг {n}",
    other: { business: "Вы клиент? Инструкция для клиентов", client: "У вас бизнес? Инструкция для бизнеса" },
    pages: {
      business: { title: "Как пользоваться: для бизнеса", intro: "Выберите, что хотите сделать. Стрелка на картинке показывает, куда нажать." },
      client: { title: "Как пользоваться: для клиентов", intro: "Выберите, что хотите сделать. Стрелка на картинке показывает, куда нажать." },
    },
    topics: {
      start: {
        title: "Создать свой бизнес",
        steps: [
          "На главной странице нажмите «{home.rowBusiness}», затем «{business.ctaSignup}».",
          "Введите название, почту и пароль. Нажмите «{signup.submit}».",
          "Выберите, чем вы занимаетесь, и нажмите «{onboarding.next}».",
          "Напишите услугу, сколько минут она длится и цену. Нажмите «{onboarding.next}».",
          "Готово. Нажмите «{settings.onlineBooking.copy}» и отправьте эту ссылку клиентам.",
        ],
      },
      services: {
        title: "Добавить услуги и цены",
        steps: [
          "Внизу нажмите «{nav.more}», затем «{nav.settings}».",
          "Откройте «{settings.services.label}».",
          "Нажмите «{settingsServices.addButton}». Напишите название, время и цену, затем сохраните.",
        ],
      },
      team: {
        title: "Указать часы работы и сотрудников",
        steps: [
          "В настройках откройте «{settings.hours.label}».",
          "Поставьте время начала и конца для каждого дня. В выходной снимите галочку «{hoursSettings.open}». Внизу нажмите «{hoursSettings.save}».",
          "Вернитесь в настройки и откройте «{settings.staff.label}».",
          "Нажмите «{staffSettings.addButton}», если вы работаете не одни.",
        ],
      },
      link: {
        title: "Отправить клиентам ссылку для записи",
        steps: ["В настройках прокрутите вниз до «{settings.onlineBooking.title}». Нажмите «{settings.onlineBooking.copy}» и вставьте ссылку в сообщение или в профиль соцсети."],
      },
      requests: {
        title: "Подтвердить, перенести или отменить запись",
        steps: [
          "Новая заявка видна на странице «{nav.today}». Нажмите на неё.",
          "Чтобы принять клиента, нажмите «{quickActions.confirm}».",
          "Если время не подходит, нажмите «{quickActions.move}» и выберите другое.",
          "Чтобы отказать, нажмите «{quickActions.cancel}».",
        ],
      },
      manual: {
        title: "Самому записать клиента",
        steps: [
          "Клиент позвонил или пришёл? Нажмите круглую кнопку «+» внизу.",
          "Выберите «{quickCreate.appointment}».",
          "Найдите клиента или добавьте нового. Ниже выберите услугу, день и время.",
          "Прокрутите вниз и нажмите «{appointment.save}».",
        ],
      },
      book: {
        title: "Записаться на услугу",
        steps: [
          "Откройте ссылку, которую вам прислали, и выберите услугу.",
          "Выберите специалиста. Если вам всё равно, нажмите «{booking.anyStaff}».",
          "Выберите день. Серые дни заняты или выходные.",
          "Выберите удобное время.",
          "Напишите имя и почту, затем нажмите «{booking.confirmBooking}».",
        ],
      },
      status: {
        title: "Понять, подтверждена ли запись",
        steps: [
          "Если написано «{booking.requestTitle}», бизнес ещё должен ответить. Приходить пока рано.",
          "Когда в «{client.introBookingsCta}» стоит «{appointmentStatus.confirmed}», вас ждут.",
        ],
      },
      change: {
        title: "Перенести или отменить запись",
        steps: [
          "Откройте «{client.introBookingsCta}» и нажмите «{client.reschedule}».",
          "Выберите новый день и время, затем нажмите «{client.rescheduleConfirm}».",
          "Не сможете прийти? Нажмите «{client.cancelBooking}».",
        ],
      },
      mine: {
        title: "Найти все свои записи",
        steps: [
          "Сразу после записи нажмите «{client.createAccountCta}». Делайте это в том же браузере.",
          "Напишите имя, почту и придумайте пароль. Нажмите «{client.signupSubmit}».",
          "В следующий раз откройте вход для клиентов и нажмите «{client.introBookingsCta}».",
        ],
      },
    },
  },
  uk: {
    choose: { question: "Оберіть, хто ви", client: "Я клієнт і хочу записатися", business: "У мене бізнес" },
    linkHint: "Покрокові інструкції з картинками",
    stepLabel: "Крок {n}",
    other: { business: "Ви клієнт? Інструкція для клієнтів", client: "У вас бізнес? Інструкція для бізнесу" },
    pages: {
      business: { title: "Як користуватися: для бізнесу", intro: "Оберіть, що хочете зробити. Стрілка на картинці показує, куди натиснути." },
      client: { title: "Як користуватися: для клієнтів", intro: "Оберіть, що хочете зробити. Стрілка на картинці показує, куди натиснути." },
    },
    topics: {
      start: {
        title: "Створити свій бізнес",
        steps: [
          "На головній сторінці натисніть «{home.rowBusiness}», потім «{business.ctaSignup}».",
          "Введіть назву, пошту й пароль. Натисніть «{signup.submit}».",
          "Оберіть, чим ви займаєтеся, і натисніть «{onboarding.next}».",
          "Напишіть послугу, скільки хвилин вона триває, і ціну. Натисніть «{onboarding.next}».",
          "Готово. Натисніть «{settings.onlineBooking.copy}» і надішліть це посилання клієнтам.",
        ],
      },
      services: {
        title: "Додати послуги та ціни",
        steps: [
          "Унизу натисніть «{nav.more}», потім «{nav.settings}».",
          "Відкрийте «{settings.services.label}».",
          "Натисніть «{settingsServices.addButton}». Напишіть назву, час і ціну, потім збережіть.",
        ],
      },
      team: {
        title: "Вказати години роботи та співробітників",
        steps: [
          "У налаштуваннях відкрийте «{settings.hours.label}».",
          "Поставте час початку й кінця для кожного дня. У вихідний зніміть позначку «{hoursSettings.open}». Унизу натисніть «{hoursSettings.save}».",
          "Поверніться в налаштування й відкрийте «{settings.staff.label}».",
          "Натисніть «{staffSettings.addButton}», якщо ви працюєте не самі.",
        ],
      },
      link: {
        title: "Надіслати клієнтам посилання для запису",
        steps: ["У налаштуваннях прокрутіть униз до «{settings.onlineBooking.title}». Натисніть «{settings.onlineBooking.copy}» і вставте посилання в повідомлення або в профіль соцмережі."],
      },
      requests: {
        title: "Підтвердити, перенести або скасувати запис",
        steps: [
          "Новий запит видно на сторінці «{nav.today}». Натисніть на нього.",
          "Щоб прийняти клієнта, натисніть «{quickActions.confirm}».",
          "Якщо час не підходить, натисніть «{quickActions.move}» і оберіть інший.",
          "Щоб відмовити, натисніть «{quickActions.cancel}».",
        ],
      },
      manual: {
        title: "Самостійно записати клієнта",
        steps: [
          "Клієнт зателефонував або прийшов? Натисніть круглу кнопку «+» унизу.",
          "Оберіть «{quickCreate.appointment}».",
          "Знайдіть клієнта або додайте нового. Нижче оберіть послугу, день і час.",
          "Прокрутіть униз і натисніть «{appointment.save}».",
        ],
      },
      book: {
        title: "Записатися на послугу",
        steps: [
          "Відкрийте посилання, яке вам надіслали, і оберіть послугу.",
          "Оберіть спеціаліста. Якщо вам байдуже, натисніть «{booking.anyStaff}».",
          "Оберіть день. Сірі дні зайняті або вихідні.",
          "Оберіть зручний час.",
          "Напишіть ім'я та пошту, потім натисніть «{booking.confirmBooking}».",
        ],
      },
      status: {
        title: "Зрозуміти, чи підтверджено запис",
        steps: [
          "Якщо написано «{booking.requestTitle}», бізнес ще має відповісти. Приходити поки рано.",
          "Коли в «{client.introBookingsCta}» стоїть «{appointmentStatus.confirmed}», на вас чекають.",
        ],
      },
      change: {
        title: "Перенести або скасувати запис",
        steps: [
          "Відкрийте «{client.introBookingsCta}» і натисніть «{client.reschedule}».",
          "Оберіть новий день і час, потім натисніть «{client.rescheduleConfirm}».",
          "Не зможете прийти? Натисніть «{client.cancelBooking}».",
        ],
      },
      mine: {
        title: "Знайти всі свої записи",
        steps: [
          "Одразу після запису натисніть «{client.createAccountCta}». Робіть це в тому самому браузері.",
          "Напишіть ім'я, пошту та придумайте пароль. Натисніть «{client.signupSubmit}».",
          "Наступного разу відкрийте вхід для клієнтів і натисніть «{client.introBookingsCta}».",
        ],
      },
    },
  },
  de: {
    choose: { question: "Wählen Sie aus, was zu Ihnen passt", client: "Ich möchte einen Termin buchen", business: "Ich habe ein Unternehmen" },
    linkHint: "Anleitungen mit Bildern, Schritt für Schritt",
    stepLabel: "Schritt {n}",
    other: { business: "Sie sind Kunde? Zur Anleitung für Kunden", client: "Sie haben ein Unternehmen? Zur Anleitung für Unternehmen" },
    pages: {
      business: { title: "So funktioniert’s: für Unternehmen", intro: "Wählen Sie aus, was Sie tun möchten. Der Pfeil im Bild zeigt, wohin Sie tippen." },
      client: { title: "So funktioniert’s: für Kunden", intro: "Wählen Sie aus, was Sie tun möchten. Der Pfeil im Bild zeigt, wohin Sie tippen." },
    },
    topics: {
      start: {
        title: "Unternehmen anlegen",
        steps: [
          "Tippen Sie auf der Startseite auf „{home.rowBusiness}“ und dann auf „{business.ctaSignup}“.",
          "Geben Sie Name, E-Mail und Passwort ein. Tippen Sie auf „{signup.submit}“.",
          "Wählen Sie Ihre Branche und tippen Sie auf „{onboarding.next}“.",
          "Tragen Sie eine Leistung, ihre Dauer in Minuten und den Preis ein. Tippen Sie auf „{onboarding.next}“.",
          "Fertig. Tippen Sie auf „{settings.onlineBooking.copy}“ und schicken Sie diesen Link an Ihre Kunden.",
        ],
      },
      services: {
        title: "Leistungen und Preise hinzufügen",
        steps: [
          "Tippen Sie unten auf „{nav.more}“ und dann auf „{nav.settings}“.",
          "Öffnen Sie „{settings.services.label}“.",
          "Tippen Sie auf „{settingsServices.addButton}“. Tragen Sie Name, Dauer und Preis ein und speichern Sie.",
        ],
      },
      team: {
        title: "Öffnungszeiten und Mitarbeitende eintragen",
        steps: [
          "Öffnen Sie in den Einstellungen „{settings.hours.label}“.",
          "Stellen Sie für jeden Tag Beginn und Ende ein. Entfernen Sie an freien Tagen das Häkchen bei „{hoursSettings.open}“. Tippen Sie unten auf „{hoursSettings.save}“.",
          "Gehen Sie zurück zu den Einstellungen und öffnen Sie „{settings.staff.label}“.",
          "Tippen Sie auf „{staffSettings.addButton}“, wenn Sie nicht allein arbeiten.",
        ],
      },
      link: {
        title: "Buchungslink an Kunden schicken",
        steps: ["Scrollen Sie in den Einstellungen nach unten zu „{settings.onlineBooking.title}“. Tippen Sie auf „{settings.onlineBooking.copy}“ und fügen Sie den Link in eine Nachricht oder Ihr Social-Media-Profil ein."],
      },
      requests: {
        title: "Termin bestätigen, verschieben oder stornieren",
        steps: [
          "Eine neue Anfrage sehen Sie auf der Seite „{nav.today}“. Tippen Sie darauf.",
          "Um den Termin anzunehmen, tippen Sie auf „{quickActions.confirm}“.",
          "Passt die Zeit nicht, tippen Sie auf „{quickActions.move}“ und wählen eine andere.",
          "Um abzusagen, tippen Sie auf „{quickActions.cancel}“.",
        ],
      },
      manual: {
        title: "Selbst einen Kunden eintragen",
        steps: [
          "Ein Kunde hat angerufen oder ist vorbeigekommen? Tippen Sie unten auf die runde Taste „+“.",
          "Wählen Sie „{quickCreate.appointment}“.",
          "Suchen Sie den Kunden oder fügen Sie einen neuen hinzu. Wählen Sie darunter Leistung, Tag und Uhrzeit.",
          "Scrollen Sie nach unten und tippen Sie auf „{appointment.save}“.",
        ],
      },
      book: {
        title: "Einen Termin buchen",
        steps: [
          "Öffnen Sie den Link, den Sie bekommen haben, und wählen Sie eine Leistung.",
          "Wählen Sie, wer Sie bedienen soll. Ist es Ihnen egal, tippen Sie auf „{booking.anyStaff}“.",
          "Wählen Sie einen Tag. Graue Tage sind belegt oder geschlossen.",
          "Wählen Sie eine passende Uhrzeit.",
          "Geben Sie Name und E-Mail ein und tippen Sie auf „{booking.confirmBooking}“.",
        ],
      },
      status: {
        title: "Prüfen, ob der Termin bestätigt ist",
        steps: [
          "Steht dort „{booking.requestTitle}“, muss das Unternehmen noch antworten. Der Termin steht noch nicht fest.",
          "Steht unter „{client.introBookingsCta}“ der Status „{appointmentStatus.confirmed}“, werden Sie erwartet.",
        ],
      },
      change: {
        title: "Termin verschieben oder stornieren",
        steps: [
          "Öffnen Sie „{client.introBookingsCta}“ und tippen Sie auf „{client.reschedule}“.",
          "Wählen Sie einen neuen Tag und eine Uhrzeit und tippen Sie auf „{client.rescheduleConfirm}“.",
          "Sie können nicht kommen? Tippen Sie auf „{client.cancelBooking}“.",
        ],
      },
      mine: {
        title: "Alle eigenen Termine finden",
        steps: [
          "Tippen Sie direkt nach der Buchung auf „{client.createAccountCta}“. Bleiben Sie dabei im selben Browser.",
          "Geben Sie Name und E-Mail ein und denken Sie sich ein Passwort aus. Tippen Sie auf „{client.signupSubmit}“.",
          "Öffnen Sie beim nächsten Mal den Zugang für Kunden und tippen Sie auf „{client.introBookingsCta}“.",
        ],
      },
    },
  },
  en: {
    choose: { question: "Choose what fits you", client: "I am a client and want to book", business: "I run a business" },
    linkHint: "Step-by-step guides with pictures",
    stepLabel: "Step {n}",
    other: { business: "Are you a client? See the guide for clients", client: "Do you run a business? See the guide for businesses" },
    pages: {
      business: { title: "How it works: for businesses", intro: "Choose what you want to do. The arrow in the picture shows where to tap." },
      client: { title: "How it works: for clients", intro: "Choose what you want to do. The arrow in the picture shows where to tap." },
    },
    topics: {
      start: {
        title: "Set up your business",
        steps: [
          "On the home page, tap “{home.rowBusiness}”, then “{business.ctaSignup}”.",
          "Enter a name, email and password. Tap “{signup.submit}”.",
          "Choose what you do and tap “{onboarding.next}”.",
          "Enter a service, how many minutes it takes and the price. Tap “{onboarding.next}”.",
          "Done. Tap “{settings.onlineBooking.copy}” and send this link to your clients.",
        ],
      },
      services: {
        title: "Add services and prices",
        steps: [
          "Tap “{nav.more}” at the bottom, then “{nav.settings}”.",
          "Open “{settings.services.label}”.",
          "Tap “{settingsServices.addButton}”. Enter the name, duration and price, then save.",
        ],
      },
      team: {
        title: "Set opening hours and staff",
        steps: [
          "In the settings, open “{settings.hours.label}”.",
          "Set the start and end time for each day. On days off, untick “{hoursSettings.open}”. Tap “{hoursSettings.save}” at the bottom.",
          "Go back to the settings and open “{settings.staff.label}”.",
          "Tap “{staffSettings.addButton}” if you do not work alone.",
        ],
      },
      link: {
        title: "Send clients your booking link",
        steps: ["In the settings, scroll down to “{settings.onlineBooking.title}”. Tap “{settings.onlineBooking.copy}” and paste the link into a message or your social media profile."],
      },
      requests: {
        title: "Confirm, move or cancel an appointment",
        steps: [
          "A new request appears on the “{nav.today}” page. Tap it.",
          "To accept the client, tap “{quickActions.confirm}”.",
          "If the time does not suit you, tap “{quickActions.move}” and choose another.",
          "To decline, tap “{quickActions.cancel}”.",
        ],
      },
      manual: {
        title: "Add an appointment yourself",
        steps: [
          "Did a client call or drop in? Tap the round “+” button at the bottom.",
          "Choose “{quickCreate.appointment}”.",
          "Find the client or add a new one. Below, choose the service, day and time.",
          "Scroll down and tap “{appointment.save}”.",
        ],
      },
      book: {
        title: "Book a service",
        steps: [
          "Open the link you were sent and choose a service.",
          "Choose a specialist. If you don't mind who, tap “{booking.anyStaff}”.",
          "Choose a day. Grey days are full or closed.",
          "Choose a time that suits you.",
          "Enter your name and email, then tap “{booking.confirmBooking}”.",
        ],
      },
      status: {
        title: "Check whether your booking is confirmed",
        steps: [
          "If it says “{booking.requestTitle}”, the business still has to answer. Your booking is not fixed yet.",
          "When “{client.introBookingsCta}” shows “{appointmentStatus.confirmed}”, they are expecting you.",
        ],
      },
      change: {
        title: "Move or cancel a booking",
        steps: [
          "Open “{client.introBookingsCta}” and tap “{client.reschedule}”.",
          "Choose a new day and time, then tap “{client.rescheduleConfirm}”.",
          "Can't make it? Tap “{client.cancelBooking}”.",
        ],
      },
      mine: {
        title: "Find all your bookings",
        steps: [
          "Right after booking, tap “{client.createAccountCta}”. Stay in the same browser.",
          "Enter your name and email and choose a password. Tap “{client.signupSubmit}”.",
          "Next time, open the client entrance and tap “{client.introBookingsCta}”.",
        ],
      },
    },
  },
};
