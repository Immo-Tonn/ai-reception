import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, stepCountIs, tool } from "ai";
import type { AiConfig } from "./config";
import type { AiGenerateParams, AiGenerateResult, AiProvider } from "./provider";

/** OpenAI data-residency endpoint for Europe (used when OPENAI_EU_RESIDENCY=true). */
export const OPENAI_EU_BASE_URL = "https://eu.api.openai.com/v1";

/**
 * The ONLY file that imports the AI SDK (a static test enforces it). The model is
 * always an OpenAI provider OBJECT, never a "provider/model" string (a string would
 * be routed through the Vercel AI Gateway). `store: false` is sent with EVERY
 * request: OpenAI must not keep the conversation.
 */
export function createOpenAIProvider(config: Pick<AiConfig, "apiKey" | "model" | "euResidency">): AiProvider {
  const openai = createOpenAI({
    apiKey: config.apiKey,
    baseURL: config.euResidency ? OPENAI_EU_BASE_URL : "https://api.openai.com/v1",
  });

  return {
    async generate(params: AiGenerateParams): Promise<AiGenerateResult> {
      const tools = Object.fromEntries(
        params.tools.map((t) => [
          t.name,
          tool({
            description: t.description,
            inputSchema: t.inputSchema,
            execute: async (input: unknown) => t.execute(input),
          }),
        ]),
      );
      const result = await generateText({
        model: openai.responses(config.model),
        instructions: params.instructions,
        messages: params.messages,
        tools,
        stopWhen: stepCountIs(params.maxSteps),
        maxOutputTokens: params.maxOutputTokens,
        abortSignal: params.abortSignal,
        providerOptions: { openai: { store: false } },
      });
      return {
        text: result.text,
        usage: { inputTokens: result.usage.inputTokens ?? 0, outputTokens: result.usage.outputTokens ?? 0 },
        model: config.model,
      };
    },
  };
}
