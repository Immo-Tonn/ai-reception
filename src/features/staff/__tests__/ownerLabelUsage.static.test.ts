import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getStaffLabel, staffSentence } from "../label";

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "__tests__" ? [] : walk(path.join(dir, e.name))) : e.name.endsWith(".tsx") ? [path.join(dir, e.name)] : [],
  );

describe("the stored \"You\" never reaches the screen untranslated", () => {
  it("label and sentence helpers", () => {
    expect(getStaffLabel("You", "Вы")).toBe("Вы");
    expect(getStaffLabel("Elena", "Вы")).toBe("Elena");
    expect(staffSentence("You", "{staff} не работает", "Вы не работаете")).toBe("Вы не работаете");
    expect(staffSentence("A$&", "{name}: {staff}", "x")).toBe("A$&: A$&");
  });

  it("no screen prints a raw team name", () => {
    const raw = /(?:>|\s)\{\s*(?:member|item|c|appointment|entry|booking|message)\.(?:staffName|staff|preferredStaff|authorName)\s*\}|<span>\{member\.name\}|\.replace\("\{(?:staff|name)\}", (?:appointment\.)?staff(?:Name)?\)/;
    const offenders = [...walk("src/app"), ...walk("src/components")].filter((f) =>
      raw.test(readFileSync(f, "utf8").replace(/blockedDescription\.replace\([^)]*\)/g, "")),
    );
    expect(offenders).toEqual([]);
  });
});
