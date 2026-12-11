import { describe, expect, it } from "vitest";
import { aiChatSchema } from "@/server/validation/aiChat.schema";
import { buildChatHistory, type HistoryEntry } from "../chatHistory";

const user = (text: string): HistoryEntry => ({ kind: "text", id: text, role: "user", text });
const reply = (text: string): HistoryEntry => ({ kind: "text", id: text, role: "assistant", text });

/** `n` answered questions followed by a new, still unanswered one. */
function dialogue(n: number): HistoryEntry[] {
  const thread: HistoryEntry[] = [{ kind: "text", id: "intro", role: "assistant", text: "Welcome" }];
  for (let i = 1; i <= n; i++) thread.push(user(`question ${i}`), reply(`answer ${i}`));
  thread.push(user("newest question"));
  return thread;
}

describe("buildChatHistory", () => {
  it("stays acceptable to the server however long the dialogue gets", () => {
    for (const turns of [25, 200]) {
      const messages = buildChatHistory(dialogue(turns));
      expect(aiChatSchema.safeParse({ messages }).success).toBe(true);
    }
  });

  it("sends only the last 10 messages, ending with the new question", () => {
    const messages = buildChatHistory(dialogue(25));
    expect(messages).toHaveLength(10);
    expect(messages.at(-1)).toEqual({ role: "user", content: "newest question" });
    expect(messages.at(-2)).toEqual({ role: "assistant", content: "answer 25" });
  });

  it("leaves out the intro, error notices and action cards", () => {
    const messages = buildChatHistory([
      { kind: "text", id: "intro", role: "assistant", text: "Welcome" },
      user("first"),
      { kind: "text", id: "n1", role: "assistant", text: "Try again later", notice: true },
      { kind: "action", id: "a1", role: "assistant" },
      user("second"),
    ]);
    expect(messages).toEqual([
      { role: "user", content: "first" },
      { role: "user", content: "second" },
    ]);
  });
});
