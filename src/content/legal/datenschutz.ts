/**
 * Datenschutzerklärung — German canonical text, written from what the code does
 * (2026-12-17). `datenschutzApproved` was set to true on 2026-12-20 on the team
 * lead's instruction (treating the text as reviewed). No external legal review is
 * recorded in this repository; docs/LEGAL_TODO.md keeps the open questions.
 * When a feature, processor or retention period changes, change this text too.
 * Open legal points: docs/LEGAL_TODO.md.
 */

export const datenschutzApproved = true;

/** ISO date (YYYY-MM-DD) of the text. */
export const datenschutzLastUpdated: string | null = "2026-12-21";

export interface DatenschutzBlock {
  heading?: string;
  paragraphs?: string[];
  items?: string[];
}

export interface DatenschutzSection {
  id: string;
  title: string;
  blocks: DatenschutzBlock[];
}

export const datenschutzSections: DatenschutzSection[] = [
  {
    id: "verantwortlicher",
    title: "Verantwortlicher",
    blocks: [
      {
        paragraphs: [
          "Verantwortlicher im Sinne der Datenschutz-Grundverordnung (DSGVO) für LiveTermin (livetermin.de) ist:",
          "Labrity, Inhaber: Andreas Tonn, Sessendrupweg 54, 48161 Münster, Deutschland. E-Mail: labrity@web.de, Telefon: +49 174 345 44 19.",
        ],
      },
      {
        heading: "Zwei Rollen",
        paragraphs: [
          "Für die Konten auf LiveTermin und für den Betrieb der Website sind wir verantwortlich.",
          "Für die Daten, die ein Betrieb über seine Kundinnen und Kunden erfasst (zum Beispiel Buchungen, Kundenkartei, Rechnungen), ist der jeweilige Betrieb verantwortlich. Wir verarbeiten diese Daten in seinem Auftrag (Art. 28 DSGVO). Wenden Sie sich mit Anliegen dazu bitte zuerst an den Betrieb.",
        ],
      },
    ],
  },
  {
    id: "verarbeitete-daten",
    title: "Verarbeitete Daten und Zwecke",
    blocks: [
      {
        heading: "Aufruf der Website",
        paragraphs: [
          "Beim Aufruf verarbeitet unser Hosting-Anbieter technische Daten: IP-Adresse, Datum und Uhrzeit, aufgerufene Seite, Browser und Betriebssystem, Referrer. Sie sind nötig, um die Seite auszuliefern und vor Angriffen zu schützen.",
        ],
      },
      {
        heading: "Konto (Betriebe und Kundschaft)",
        paragraphs: [
          "Bei der Registrierung verarbeiten wir E-Mail-Adresse, Passwort und die gewählte Sprache. Das Passwort wird nur als Hashwert gespeichert.",
        ],
      },
      {
        heading: "Anmeldung mit Google",
        paragraphs: [
          "Wenn Sie „Mit Google anmelden“ nutzen, erhalten wir von Google Ihre E-Mail-Adresse, Ihren Namen und gegebenenfalls Ihr Profilbild. Ihr Google-Passwort erhalten wir nicht. Die Anmeldung mit Google gibt uns keinen Zugriff auf Ihre E-Mails, Kontakte oder Ihren Kalender.",
        ],
      },
      {
        heading: "Daten der Betriebe",
        paragraphs: [
          "Name und Angaben zum Betrieb, Leistungen, Teammitglieder, Arbeitszeiten, Abwesenheiten und Einstellungen. Je nach genutzter Funktion außerdem Aufträge, Angebote, Rechnungen, Wartelisten, Nachrichten im Posteingang und Auswertungen.",
        ],
      },
      {
        heading: "Online-Terminbuchung und Kundenkartei",
        paragraphs: [
          "Bei einer Buchung verarbeiten wir Name, Kontaktdaten (E-Mail-Adresse, Telefonnummer), die gewählte Leistung, Termin, Teammitglied und freiwillige Angaben. Die Daten gehen an den Betrieb, bei dem Sie buchen.",
          "Bitte tragen Sie in Freitextfelder keine Gesundheitsdaten oder andere besonders schützenswerte Angaben ein.",
        ],
      },
      {
        heading: "Kundenkonto und Kalender-Abonnement",
        paragraphs: [
          "Mit einem Kundenkonto sehen Sie Ihre Buchungen. Wenn Sie Termine in Ihren eigenen Kalender übernehmen oder abonnieren, erhält Ihr Kalenderprogramm die Termindaten über einen persönlichen, geheimen Link. Geben Sie diesen Link nicht weiter.",
        ],
      },
      {
        heading: "KI-Assistent (soweit aktiviert)",
        paragraphs: [
          "Für Betriebe: Ein Assistent beantwortet Fragen zu Terminen und Kundschaft. Er kann nur lesen. Dafür werden die Frage und die benötigten Daten an OpenAI übermittelt, darunter Termine sowie Name, E-Mail-Adresse, Telefonnummer, Markierungen und letzter Besuch von Kundinnen und Kunden. Notizen und Preise werden nicht übermittelt.",
          "Auf der öffentlichen Buchungsseite: Ein Buchungshelfer beantwortet Fragen zu Leistungen und freien Zeiten. Ihre Nachrichten werden dafür an OpenAI übermittelt. Bitte geben Sie im Chat keine persönlichen Daten ein. Der Helfer bucht nicht selbst.",
          "Wir speichern die Chat-Inhalte nicht, sondern nur Verbrauchswerte (Anzahl der Token, Modell, Zeitpunkt). Wir weisen OpenAI an, die Anfragen nicht zu speichern; eine kurzzeitige Speicherung zur Missbrauchserkennung nach den Bedingungen von OpenAI ist möglich. Es findet keine automatisierte Entscheidung im Sinne von Art. 22 DSGVO statt.",
        ],
      },
      {
        heading: "Kostenpflichtige Tarife (soweit angeboten)",
        paragraphs: [
          "Die Bezahlung läuft über Stripe. Zahlungsdaten wie Kartennummern geben Sie direkt bei Stripe ein; wir erhalten sie nicht. Wir speichern Kennungen des Kunden und des Abonnements, den Tarif und dessen Status.",
        ],
      },
      {
        heading: "E-Mails",
        paragraphs: [
          "Wir versenden E-Mails, die für das Konto nötig sind, zum Beispiel zur Bestätigung Ihrer E-Mail-Adresse oder mit einem Code für ein neues Passwort. Dafür werden Ihre E-Mail-Adresse, die Sprache und der Inhalt der Nachricht durch unseren E-Mail-Dienstleister Resend verarbeitet (siehe „Empfänger und Auftragsverarbeiter“). Werbung versenden wir nicht. Benachrichtigungen zu Terminen per E-Mail versenden wir derzeit nicht.",
          "Wenn Sie uns schreiben oder anrufen, verarbeiten wir Ihre Angaben, um Ihr Anliegen zu bearbeiten. Unser E-Mail-Postfach wird bei WEB.DE geführt.",
        ],
      },
      {
        heading: "Schutz vor Missbrauch",
        paragraphs: [
          "Um automatisierte Angriffe zu begrenzen, zählen wir Anfragen. Dabei wird die IP-Adresse nur als Hashwert gespeichert. Wichtige Änderungen an Daten werden protokolliert, damit sie nachvollziehbar bleiben.",
          "Tritt auf der Website ein Fehler auf oder blockiert Ihr Browser aus Sicherheitsgründen eine Ressource, erhalten wir eine technische Meldung mit der Fehlerbeschreibung und dem Seitenbereich. Daraus entfernen wir persönliche Angaben und leiten sie an unser Team weiter (über Telegram). Besuche werden nicht gemeldet.",
        ],
      },
    ],
  },
  {
    id: "rechtsgrundlagen",
    title: "Rechtsgrundlagen",
    blocks: [
      {
        items: [
          "Art. 6 Abs. 1 lit. b DSGVO: Vertrag und vorvertragliche Maßnahmen (Konto, Buchung, Tarif, notwendige E-Mails).",
          "Art. 6 Abs. 1 lit. c DSGVO: gesetzliche Pflichten, zum Beispiel Aufbewahrung von Rechnungen.",
          "Art. 6 Abs. 1 lit. f DSGVO: berechtigtes Interesse an einem sicheren und funktionierenden Dienst (Protokolle, Missbrauchsschutz).",
          "Art. 6 Abs. 1 lit. a DSGVO: Einwilligung, soweit wir im Einzelfall danach fragen; sie kann jederzeit für die Zukunft widerrufen werden.",
        ],
      },
      {
        paragraphs: ["E-Mail-Adresse und Passwort (oder die Anmeldung mit Google) sind für ein Konto erforderlich. Ohne diese Angaben kann kein Konto angelegt werden."],
      },
    ],
  },
  {
    id: "empfaenger",
    title: "Empfänger und Auftragsverarbeiter",
    blocks: [
      {
        items: [
          "Vercel Inc., USA: Hosting der Website. Die Serverfunktionen laufen in der EU (Frankfurt am Main).",
          "Supabase Inc.: Datenbank und Anmeldung. Die Datenbank liegt in der EU (Frankfurt am Main).",
          "Google Ireland Limited / Google LLC: Anmeldung mit Google und, soweit verbunden, Google Kalender.",
          "OpenAI (OpenAI Ireland Ltd. / OpenAI, L.L.C.): KI-Assistent, soweit aktiviert.",
          "Stripe Payments Europe, Ltd., Irland: Zahlungen, soweit kostenpflichtige Tarife genutzt werden.",
          "Resend, Inc., USA: Versand der E-Mails zum Konto (Bestätigung der E-Mail-Adresse, Code für ein neues Passwort). Der Versand läuft über Server in Irland (EU).",
          "1&1 Mail & Media GmbH (WEB.DE): E-Mail-Postfach für Ihre Anfragen.",
          "Telegram Messenger Inc. / Telegram FZ-LLC: technische Fehlermeldungen an unser Team, ohne persönliche Angaben.",
        ],
      },
      {
        heading: "Übermittlung in Drittländer",
        paragraphs: [
          "Einige Anbieter verarbeiten Daten auch in den USA. Die Übermittlung erfolgt auf Grundlage eines Angemessenheitsbeschlusses (EU-U.S. Data Privacy Framework, Art. 45 DSGVO) oder von Standardvertragsklauseln (Art. 46 DSGVO).",
        ],
      },
    ],
  },
  {
    id: "speicherdauer",
    title: "Speicherdauer",
    blocks: [
      {
        items: [
          "Kontodaten: solange das Konto besteht. Die Löschung können Sie per E-Mail verlangen.",
          "Kundendaten eines Betriebs: Der Betrieb entscheidet über die Dauer und kann Daten anonymisieren. Eine automatische Löschung findet derzeit nicht statt.",
          "Nicht genutzte Links zur Zuordnung einer Buchung zu einem Konto: Löschung 30 Tage nach Ablauf.",
          "Rechnungen und andere Unterlagen mit gesetzlicher Aufbewahrungspflicht: für die gesetzliche Dauer.",
          "Gelöschte Daten können noch in Sicherungskopien enthalten sein, bis diese gelöscht werden.",
          "Protokolldaten des Hostings: nach den Fristen des Anbieters.",
        ],
      },
    ],
  },
  {
    id: "cookies",
    title: "Cookies und lokale Speicherung",
    blocks: [
      {
        paragraphs: [
          "Wir verwenden nur technisch notwendige bzw. von Ihnen gewünschte Speicherungen (§ 25 Abs. 2 Nr. 2 TDDDG). Es gibt keine Werbung, kein Tracking und keine Analyse-Dienste. Schriftarten werden von unserem eigenen Server geladen.",
        ],
        items: [
          "Anmeldung: Sitzungs-Cookies (Namen beginnen mit „sb-“).",
          "Sprache und Farbschema: „serviceos_locale“, „serviceos_theme“.",
          "Zuordnung von Gastbuchungen: „serviceos_claims“ (7 Tage).",
          "Passwort zurücksetzen und Anmeldung mit Google: „serviceos_pw_reset“ (bis zu 24 Stunden), „sos_google_ctx“ (wenige Minuten).",
          "Google-Kalender-Verbindung: „serviceos_gcal_…“ (10 bis 30 Minuten).",
          "Demo-Bereich und Ansichtseinstellungen: „serviceos_demo_role“ sowie Einträge im lokalen Speicher Ihres Browsers.",
          "Ein Service Worker speichert nur Programmdateien und Symbole, keine persönlichen Daten.",
        ],
      },
    ],
  },
  {
    id: "betroffenenrechte",
    title: "Ihre Rechte",
    blocks: [
      {
        paragraphs: ["Sie haben nach der DSGVO folgende Rechte:"],
        items: [
          "Auskunft (Art. 15)",
          "Berichtigung (Art. 16)",
          "Löschung (Art. 17)",
          "Einschränkung der Verarbeitung (Art. 18)",
          "Datenübertragbarkeit (Art. 20)",
          "Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21)",
          "Widerruf einer Einwilligung mit Wirkung für die Zukunft (Art. 7 Abs. 3)",
        ],
      },
    ],
  },
  {
    id: "kontakt",
    title: "Kontakt und Beschwerderecht",
    blocks: [
      {
        paragraphs: [
          "Für Fragen zum Datenschutz und zur Ausübung Ihrer Rechte: labrity@web.de.",
          "Sie können sich bei einer Datenschutzaufsichtsbehörde beschweren (Art. 77 DSGVO). Für uns zuständig ist: Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (LDI NRW), Kavalleriestraße 2–4, 40213 Düsseldorf, ldi.nrw.de.",
        ],
      },
    ],
  },
];
