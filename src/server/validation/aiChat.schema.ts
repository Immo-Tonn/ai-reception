import { z } from "zod";
import { AI_MAX_HISTORY_MESSAGES } from "@/features/assistant/chatHistory";

export { AI_MAX_HISTORY_MESSAGES };

/** Limits of one chat request. */
export const AI_MAX_INPUT_CHARS = 1000;
const MAX_ASSISTANT_CHARS = 4000;

/**
 * The browser sends the recent conversation (the server keeps no chat history).
 * User messages are capped at 1000 characters; browser and service both keep
 * only the last 10 messages. The conversation must end with a user message.
 */
export const aiChatSchema = z
  .object({
    messages: z
      .array(
        z.discriminatedUnion("role", [
          z.object({ role: z.literal("user"), content: z.string().trim().min(1).max(AI_MAX_INPUT_CHARS) }),
          z.object({ role: z.literal("assistant"), content: z.string().trim().min(1).max(MAX_ASSISTANT_CHARS) }),
        ]),
      )
      .min(1)
      .max(50),
  })
  .strict()
  .refine((v) => v.messages[v.messages.length - 1]?.role === "user", { message: "last message must be from the user" });

export type AiChatInput = z.infer<typeof aiChatSchema>;
