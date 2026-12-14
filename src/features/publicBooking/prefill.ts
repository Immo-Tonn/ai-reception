/**
 * The pre-filled booking the helper proposes travels as URL parameters
 * (?svc=&staff=&date=&time=&sn=). Nothing personal is in it. The server page validates
 * every value against the business's real catalog before the form uses it.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface PrefillInput {
  serviceId: string;
  staffId: string | null;
  staffName: string;
  date: string;
  time: string;
}

export function prefillQuery(p: PrefillInput): string {
  const q = new URLSearchParams({ svc: p.serviceId, date: p.date, time: p.time });
  if (p.staffId) q.set("staff", p.staffId);
  return q.toString();
}

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Validated against the catalog; `null` when anything is off (the form then simply starts at the first step). */
export function parsePrefill(
  raw: Raw,
  catalog: { services: { id: string }[]; staff: { id: string; name: string }[] },
  staffLabel: (name: string) => string,
): { serviceId: string; staffId: string | null; staffName: string; date: string; time: string } | null {
  const serviceId = one(raw.svc);
  const date = one(raw.date);
  const time = one(raw.time);
  const staffId = one(raw.staff) ?? null;
  if (!serviceId || !UUID.test(serviceId) || !catalog.services.some((s) => s.id === serviceId)) return null;
  if (!date || !DATE.test(date) || !time || !TIME.test(time)) return null;
  if (staffId === null) return { serviceId, staffId: null, staffName: "", date, time };
  const person = catalog.staff.find((s) => s.id === staffId);
  if (!person) return null;
  return { serviceId, staffId, staffName: staffLabel(person.name), date, time };
}
