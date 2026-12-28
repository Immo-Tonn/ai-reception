/** How many messages of the conversation the model sees. Shared by the browser and the server. */
export const AI_MAX_HISTORY_MESSAGES = 10;

export type HistoryEntry =
  | { kind: "text"; id: string; role: "user" | "assistant"; text: string; notice?: boolean }
  | { kind: "action"; id: string; role: "assistant" }
  | { kind: "card"; id: string };

/**
 * The part of the thread sent with a request: no intro, no error notices, only
 * the latest messages. Without the cut a long chat outgrows the request schema
 * and every further question is rejected.
 */
export function buildChatHistory(thread: HistoryEntry[]): { role: "user" | "assistant"; content: string }[] {
  return thread
    .flatMap((m) => (m.kind === "text" && m.id !== "intro" && !m.notice ? [{ role: m.role, content: m.text }] : []))
    .slice(-AI_MAX_HISTORY_MESSAGES);
}
