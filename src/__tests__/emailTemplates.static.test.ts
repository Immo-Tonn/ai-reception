import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(`supabase/templates/${file}`, "utf8");

describe.each(["confirmation", "recovery"])("e-mail template %s", (kind) => {
  const html = read(`${kind}.html`);

  it("has a body and a subject for every language, German as the fallback", () => {
    for (const lang of ["de", "en", "ru", "uk"]) expect(html).toContain(`<html lang="${lang}">`);
    const subject = read(`${kind}.subject.txt`);
    for (const lang of ["en", "ru", "uk"]) expect(subject).toContain(`eq $lang "${lang}"`);
    expect(subject).toContain("{{ else }}");
  });

  it("carries the value the person needs", () => {
    expect(html).toContain(kind === "recovery" ? "{{ .Token }}" : 'href="{{ .ConfirmationURL }}"');
  });

  it("links to Labrity and the legal pages", () => {
    expect(html).toContain('href="https://www.labrity.com"');
    expect(html).toContain('href="{{ .SiteURL }}/impressum"');
    expect(html).toContain('href="{{ .SiteURL }}/datenschutz"');
  });
});
