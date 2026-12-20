/**
 * Impressum (provider information) — the ONE file to update.
 *
 * Canonical legal text stays German and is never machine-translated. No fact
 * may be invented: every value is either a verified fact or the TODO marker,
 * which the page renders as a visible, unmistakable placeholder.
 *
 * Source (2026-12-17): the owner stated that LiveTermin is developed and
 * offered by Labrity; the data is taken from the Impressum of labrity.com.
 * `impressumApproved` was set to true on 2026-12-20 on the team lead's instruction
 * (treating the text as reviewed). No external legal review is recorded in this
 * repository; open points (legal form, VAT ID): docs/LEGAL_TODO.md.
 */

export const TODO = "TODO" as const;
export type TodoMarker = typeof TODO;

/** Release blocker flag, checked by `npm run check:legal`. */
export const impressumApproved = true;

export interface ImpressumField {
  id: string;
  /** German label (canonical legal wording). */
  label: string;
  value: string | TodoMarker;
  /** Only for fields that are mandatory under certain conditions. */
  conditional?: boolean;
}

export interface ImpressumSection {
  id: string;
  title: string;
  fields: ImpressumField[];
}

const PROVIDER = "Labrity";
const OWNER = "Andreas Tonn";
const STREET = "Sessendrupweg 54";
const CITY = "48161 Münster";
const COUNTRY = "Deutschland";
const EMAIL = "labrity@web.de";
const PHONE = "+49 174 345 44 19";
const PRODUCT = "LiveTermin (livetermin.de) ist ein Angebot von Labrity.";

/** Values taken from the reference Impressum (labrity.com). */
export const verifiedImpressumFacts: readonly string[] = [
  PROVIDER,
  OWNER,
  STREET,
  CITY,
  COUNTRY,
  EMAIL,
  PHONE,
  PRODUCT,
  `${OWNER}, ${STREET}, ${CITY}`,
];

export const impressumSections: ImpressumSection[] = [
  {
    id: "diensteanbieter",
    title: "Angaben gemäß § 5 DDG",
    fields: [
      { id: "providerName", label: "Anbieter", value: PROVIDER },
      { id: "owner", label: "Inhaber", value: OWNER },
      { id: "street", label: "Straße und Hausnummer", value: STREET },
      { id: "postalCity", label: "PLZ und Ort", value: CITY },
      { id: "country", label: "Land", value: COUNTRY },
      { id: "product", label: "Dienst", value: PRODUCT },
    ],
  },
  {
    id: "kontakt",
    title: "Kontaktmöglichkeiten",
    fields: [
      { id: "email", label: "E-Mail-Adresse", value: EMAIL },
      { id: "phone", label: "Telefon", value: PHONE },
    ],
  },
  {
    id: "verantwortlich",
    title: "Inhaltlich verantwortlich",
    fields: [
      { id: "responsibleName", label: "Verantwortlich für Inhalte gemäß § 18 Abs. 2 MStV", value: `${OWNER}, ${STREET}, ${CITY}` },
    ],
  },
];

export function allImpressumFields(): ImpressumField[] {
  return impressumSections.flatMap((s) => s.fields);
}

export function missingImpressumFields(): ImpressumField[] {
  return allImpressumFields().filter((f) => f.value === TODO);
}
