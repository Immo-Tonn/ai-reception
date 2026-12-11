import { describe, expect, it } from "vitest";
import { de } from "../data/de";

/** Second-person singular: pronouns and the usual verb forms. */
const INFORMAL = /(?<![\p{L}])(du|dich|dir|dein(e|en|em|er|es)?|kannst|hast|bist|willst|musst|möchtest|wählst|siehst|wirst|darfst|brauchst)(?![\p{L}])/iu;
/** "du" imperatives, at the start of a sentence or after "oder / und / dann" (the formal form is "… Sie"). */
const IMPERATIVE =
  /(^|[.!?:—–]\s+|\s(oder|und|dann)\s+)(öffne|wähle|speichere|gib|füge|klicke|tippe|prüfe|lege|erstelle|erfasse|verbinde|versuche|trage|lade|teile|kopiere|entferne|ändere|löse|stelle|setze|aktiviere|warte|nutze|verwende|starte|bestätige|lösche|sende)(?![\p{L}])(?!\s+Sie)/iu;

function strings(value: unknown, path: string): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, v]) => strings(v, `${path}.${key}`));
  return [];
}

describe("German UI texts", () => {
  it("address the user formally (\"Sie\"), never \"du\"", () => {
    const all = strings(de, "de");
    expect(all.length).toBeGreaterThan(500);
    expect(all.filter(([, text]) => INFORMAL.test(text) || IMPERATIVE.test(text))).toEqual([]);
  });
});
