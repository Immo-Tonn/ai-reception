import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** The reply is shown as plain text, so its line breaks must survive rendering. */
const css = readFileSync(
  path.resolve(__dirname, "../../../app/(app)/[workspaceSlug]/assistant/page.module.css"),
  "utf8",
);

describe("assistant reply formatting", () => {
  it("keeps line breaks inside a chat bubble", () => {
    const bubble = css.match(/(?:^|\n)\.bubble\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(bubble).toMatch(/white-space:\s*pre-wrap/);
  });
});
