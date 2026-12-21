import { describe, expect, it } from "vitest";
import { resolveFeatureFlags } from "../features";

describe("resolveFeatureFlags", () => {
  it("unset: on in development and tests, off in production builds", () => {
    expect(resolveFeatureFlags(undefined, "development")).toEqual({ finance: true, analytics: true, ai: true, ai_public: true, ai_actions: true });
    expect(resolveFeatureFlags(undefined, "test")).toEqual({ finance: true, analytics: true, ai: true, ai_public: true, ai_actions: true });
    expect(resolveFeatureFlags(undefined, "production")).toEqual({ finance: false, analytics: false, ai: false, ai_public: false, ai_actions: false });
  });

  it("set: exactly the listed modules, case-insensitive, empty = all off", () => {
    expect(resolveFeatureFlags("Finance", "production")).toEqual({ finance: true, analytics: false, ai: false, ai_public: false, ai_actions: false });
    expect(resolveFeatureFlags(" finance , analytics ", "production")).toEqual({ finance: true, analytics: true, ai: false, ai_public: false, ai_actions: false });
    expect(resolveFeatureFlags("", "development")).toEqual({ finance: false, analytics: false, ai: false, ai_public: false, ai_actions: false });
    expect(resolveFeatureFlags("ai", "production")).toEqual({ finance: false, analytics: false, ai: true, ai_public: false, ai_actions: false });
    expect(resolveFeatureFlags("ai_public", "production")).toEqual({ finance: false, analytics: false, ai: false, ai_public: true, ai_actions: false });
    expect(resolveFeatureFlags("ai,ai_actions", "production")).toEqual({ finance: false, analytics: false, ai: true, ai_public: false, ai_actions: true });
    expect(resolveFeatureFlags("unknown", "production")).toEqual({ finance: false, analytics: false, ai: false, ai_public: false, ai_actions: false });
  });
});
