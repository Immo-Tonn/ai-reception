import type { ZodType } from "zod";

/**
 * Provider-independent AI boundary (ARCHITECTURE.md). Application code
 * (assistant.service.ts, the tools) depends on THIS file only; the single
 * implementation that knows an SDK is `openaiProvider.ts`. Swapping the vendor
 * means writing another file next to it.
 */
export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** A read-only capability the model may call. `execute` receives already validated input. */
export interface AiTool {
  name: string;
  description: string;
  inputSchema: ZodType;
  execute(input: unknown): Promise<unknown>;
}

export interface AiGenerateParams {
  instructions: string;
  messages: AiChatMessage[];
  tools: AiTool[];
  maxOutputTokens: number;
  maxSteps: number;
  abortSignal?: AbortSignal;
}

export interface AiGenerateResult {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
  model: string;
}

export interface AiProvider {
  generate(params: AiGenerateParams): Promise<AiGenerateResult>;
}
