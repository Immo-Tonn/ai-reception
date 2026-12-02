import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createOpenAIProvider, OPENAI_EU_BASE_URL } from "../openaiProvider";

function responsesBody(text: string) {
  return {
    id: "resp_1",
    object: "response",
    created_at: 1,
    status: "completed",
    model: "test-model",
    output: [{ type: "message", id: "msg_1", role: "assistant", status: "completed", content: [{ type: "output_text", text, annotations: [] }] }],
    usage: { input_tokens: 12, output_tokens: 7, total_tokens: 19 },
  };
}

function mockFetch() {
  const calls: { url: string; body: Record<string, unknown>; headers: Headers }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")), headers: new Headers(init?.headers) });
      return new Response(JSON.stringify(responsesBody("Hi")), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

const params = {
  instructions: "be brief",
  messages: [{ role: "user" as const, content: "hello" }],
  tools: [{ name: "t", description: "d", inputSchema: z.object({}), execute: async () => ({}) }],
  maxOutputTokens: 600,
  maxSteps: 3,
};

describe("OpenAI provider", () => {
  it("sends store:false, the configured model and the output cap with every request; returns text and usage", async () => {
    const calls = mockFetch();
    const provider = createOpenAIProvider({ apiKey: "sk-test", model: "test-model", euResidency: false });
    const result = await provider.generate(params);
    expect(result).toEqual({ text: "Hi", usage: { inputTokens: 12, outputTokens: 7 }, model: "test-model" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.openai.com/v1/responses");
    expect(calls[0].body.store).toBe(false);
    expect(calls[0].body.model).toBe("test-model");
    expect(calls[0].body.max_output_tokens).toBe(600);
    expect(calls[0].headers.get("authorization")).toBe("Bearer sk-test");
  });

  it("goes straight to OpenAI (never an AI gateway) and uses the EU endpoint when residency is on", async () => {
    const calls = mockFetch();
    await createOpenAIProvider({ apiKey: "k", model: "m", euResidency: true }).generate(params);
    expect(calls[0].url).toBe(`${OPENAI_EU_BASE_URL}/responses`);
    expect(calls[0].url).not.toMatch(/gateway/i);
    expect(calls[0].body.store).toBe(false);
  });
});
