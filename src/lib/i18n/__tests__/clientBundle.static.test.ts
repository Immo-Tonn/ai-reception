import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "__tests__" ? [] : walk(path.join(dir, e.name))) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

describe("visitors download one language, not four", () => {
  it("no client component loads the dictionaries", () => {
    const offenders = walk("src").filter((f) => {
      const src = readFileSync(f, "utf8");
      return /^\s*"use client"/.test(src) && (/\bgetMessages\(/.test(src) || /from "[^"]*i18n\/data\//.test(src));
    });
    expect(offenders).toEqual([]);
  });
});
