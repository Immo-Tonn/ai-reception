"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Icon } from "@/components/ui";
import { buildChatHistory } from "@/features/assistant/chatHistory";
import type { Messages } from "@/lib/i18n";
import { formatDate } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { ActionCard } from "@/server/ai/actions/types";
import styles from "./page.module.css";
import { newLocalId } from "@/lib/browser";

interface TextMessage {
  kind: "text";
  id: string;
  role: "user" | "assistant";
  text: string;
  /** A notice shown in the thread (limit, error). Never sent back to the model as history. */
  notice?: boolean;
}

export type AssistantMode = "demo" | "live" | "unavailable";

interface ActionMessage {
  kind: "action";
  id: string;
  role: "assistant";
}

/** A real proposal of the assistant: nothing is changed until the user presses Confirm. */
interface CardMessage {
  kind: "card";
  id: string;
  card: ActionCard;
}

type ThreadMessage = TextMessage | ActionMessage | CardMessage;

type CardState = "idle" | "working" | "done" | "rejected" | "gone" | "slot_taken" | "outside_hours" | "forbidden" | "not_found" | "not_allowed" | "error";

export function AssistantView({
  workspaceSlug,
  messages,
  mode,
}: {
  workspaceSlug: string;
  messages: Messages["assistant"];
  mode: AssistantMode;
}) {
  const router = useRouter();
  const { locale } = useI18n();
  const [cardStates, setCardStates] = useState<Record<string, CardState>>({});
  const [thread, setThread] = useState<ThreadMessage[]>([
    { kind: "text", id: "intro", role: "assistant", text: messages.subtitle },
  ]);
  const [draft, setDraft] = useState("");
  // Which action-card messages the demo "Confirm" was already pressed on
  // — keeps the button from re-firing and shows the card as handled.
  const [confirmedActionIds, setConfirmedActionIds] = useState<Set<string>>(new Set());

  const [pending, setPending] = useState(false);
  const live = mode === "live";

  const suggestions = [
    messages.suggestion1,
    messages.suggestion2,
    messages.suggestion3,
    messages.suggestion4,
  ];

  async function sendLive(raw: string) {
    const text = raw.trim().slice(0, 1000);
    if (!text || pending) return;
    const userMessage: TextMessage = { kind: "text", id: newLocalId("user"), role: "user", text };
    // The server keeps no chat: send the recent conversation (no intro, no notices).
    const history = buildChatHistory([...thread, userMessage]);
    setThread((current) => [...current, userMessage]);
    setDraft("");
    setPending(true);
    const notice = (text: string): TextMessage => ({ kind: "text", id: newLocalId("assistant"), role: "assistant", text, notice: true });
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceSlug)}/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      if (response.ok) {
        const data = (await response.json()) as { reply?: string; actions?: ActionCard[] };
        const reply = typeof data.reply === "string" && data.reply.trim() ? data.reply : null;
        const cards: CardMessage[] = Array.isArray(data.actions)
          ? data.actions.map((card) => ({ kind: "card", id: `card-${card.id}`, card }))
          : [];
        setThread((current) => [
          ...current,
          reply ? { kind: "text", id: newLocalId("assistant"), role: "assistant", text: reply } : notice(messages.errorGeneric),
          ...cards,
        ]);
      } else if (response.status === 429) {
        const retry = Number(response.headers.get("Retry-After"));
        setThread((current) => [...current, notice(retry > 0 && retry <= 120 ? messages.tooFast : messages.limitReached)]);
      } else if (response.status === 503) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setThread((current) => [...current, notice(data.error === "budget_exhausted" ? messages.budgetExhausted : messages.unavailableNotice)]);
      } else {
        setThread((current) => [...current, notice(messages.errorGeneric)]);
      }
    } catch {
      setThread((current) => [...current, notice(messages.errorGeneric)]);
    } finally {
      setPending(false);
    }
  }

  async function answerCard(card: ActionCard, decision: "confirm" | "reject") {
    if ((cardStates[card.id] ?? "idle") !== "idle") return;
    setCardStates((c) => ({ ...c, [card.id]: "working" }));
    let next: CardState = "error";
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceSlug)}/ai/actions/${encodeURIComponent(card.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (response.ok) {
        const data = (await response.json()) as { status?: string; reason?: string };
        if (data.status === "done") next = "done";
        else if (data.status === "rejected") next = "rejected";
        else if (data.status === "gone") next = "gone";
        else if (data.status === "failed") next = (["slot_taken", "outside_hours", "forbidden", "not_found", "not_allowed"].includes(data.reason ?? "") ? data.reason : "error") as CardState;
      }
    } catch {
      /* stays "error": nothing was confirmed */
    }
    setCardStates((c) => ({ ...c, [card.id]: next }));
    if (next === "done") router.refresh();
  }

  function send(text: string) {
    if (live) {
      void sendLive(text);
      return;
    }
    if (!text.trim()) return;
    const userMessage: TextMessage = {
      kind: "text",
      id: newLocalId("user"),
      role: "user",
      text,
    };

    const isMoveRequest = /move|перенес|перенос|verschieb/i.test(text);

    const replyMessage: ThreadMessage = isMoveRequest
      ? { kind: "action", id: newLocalId("action"), role: "assistant" }
      : {
          kind: "text",
          id: newLocalId("assistant"),
          role: "assistant",
          text: messages.demoReplyIntro,
        };

    setThread((current) => [...current, userMessage, replyMessage]);
    setDraft("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  function handleConfirmAction(messageId: string) {
    if (confirmedActionIds.has(messageId)) return;
    setConfirmedActionIds((current) => new Set(current).add(messageId));
    setThread((current) => [
      ...current,
      {
        kind: "text",
        id: `${Date.now()}-confirmed`,
        role: "assistant",
        text: messages.actionConfirmedReply,
      },
    ]);
  }

  function handleEditAction() {
    router.push(`/${workspaceSlug}/calendar`);
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>
          <span className={styles.sparkDot} />
          {messages.title}
        </span>
        <h1 className={styles.greeting}>{messages.greeting}</h1>
        <p className={styles.subtitle}>{messages.subtitle}</p>
      </header>

      {mode === "demo" && (
        <div className={styles.attentionRow}>
          <span className={styles.attentionChip}>2 unconfirmed</span>
          <span className={styles.attentionChip}>€420 overdue</span>
          <span className={styles.attentionChip}>1 empty slot</span>
        </div>
      )}

      {mode === "unavailable" && (
        <div className={styles.thread}>
          <div className={styles.bubbleRow}>
            <div className={`${styles.bubble} ${styles.bubbleAssistant}`}>{messages.unavailableNotice}</div>
          </div>
        </div>
      )}

      {mode !== "unavailable" && (
      <div className={styles.thread}>
        {thread.map((message) => {
          if (message.kind === "action") {
            return (
              <div key={message.id} className={styles.bubbleRow}>
                <div className={styles.actionCard}>
                  <div className={styles.actionCardHeader}>{messages.actionMoveAppointment}</div>
                  <div className={styles.actionCardBody}>
                    <div className={styles.actionCardTitle}>Anna Müller</div>
                    <div className={styles.actionCardMeta}>Fri 25 Sep · 14:00 → 16:30</div>
                  </div>
                  <div className={styles.actionCardActions}>
                    <Button
                      size="sm"
                      onClick={() => handleConfirmAction(message.id)}
                      disabled={confirmedActionIds.has(message.id)}
                    >
                      {confirmedActionIds.has(message.id) ? messages.actionConfirmed : messages.actionConfirm}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleEditAction}>
                      {messages.actionEdit}
                    </Button>
                  </div>
                </div>
              </div>
            );
          }

          if (message.kind === "card") {
            const { card } = message;
            const state = cardStates[card.id] ?? "idle";
            const day = (iso: string) => formatDate(new Date(`${iso}T00:00:00`), locale, { weekday: "short", day: "numeric", month: "short" });
            const title = card.kind === "create_appointment" ? messages.cardBook : card.kind === "move_appointment" ? messages.cardMove : messages.cardCancel;
            const outcome: Partial<Record<CardState, string>> = {
              done: messages.cardDone,
              rejected: messages.cardRejected,
              gone: messages.cardGone,
              slot_taken: messages.cardSlotTaken,
              outside_hours: messages.cardOutsideHours,
              forbidden: messages.cardForbidden,
              not_found: messages.cardNotFound,
              not_allowed: messages.cardNotAllowed,
              error: messages.cardError,
            };
            return (
              <div key={message.id} className={styles.bubbleRow}>
                <div className={styles.actionCard}>
                  <div className={styles.actionCardHeader}>{title}</div>
                  <div className={styles.actionCardBody}>
                    <div className={styles.actionCardTitle}>{card.client}</div>
                    <div className={styles.actionCardMeta}>
                      {card.service} · {messages.cardWith.replace("{staff}", card.staff)}
                    </div>
                    <div className={styles.actionCardMeta}>
                      {card.fromDate && card.fromTime ? `${messages.cardNow}: ${day(card.fromDate)} ${card.fromTime} → ` : ""}
                      {day(card.date)} {card.time}
                    </div>
                  </div>
                  {state === "idle" || state === "working" ? (
                    <div className={styles.actionCardActions}>
                      <Button size="sm" onClick={() => void answerCard(card, "confirm")} disabled={state === "working"}>
                        {state === "working" ? messages.cardWorking : messages.cardConfirm}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => void answerCard(card, "reject")} disabled={state === "working"}>
                        {messages.cardReject}
                      </Button>
                    </div>
                  ) : (
                    <div className={styles.actionCardMeta} role="status">{outcome[state]}</div>
                  )}
                </div>
              </div>
            );
          }

          return (
            <div
              key={message.id}
              className={`${styles.bubbleRow} ${message.role === "user" ? styles.bubbleRowUser : ""}`}
            >
              <div
                className={`${styles.bubble} ${message.role === "user" ? styles.bubbleUser : styles.bubbleAssistant}`}
              >
                {message.text}
              </div>
            </div>
          );
        })}

        {pending && (
          <div className={styles.bubbleRow}>
            <div className={`${styles.bubble} ${styles.bubbleAssistant}`} role="status">{messages.thinking}</div>
          </div>
        )}

        {thread.length === 1 && (
          <div className={styles.suggestions}>
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className={styles.suggestionButton}
                onClick={() => send(suggestion)}
              >
                {suggestion}
                <Icon name="chevronRight" size={16} />
              </button>
            ))}
          </div>
        )}
      </div>
      )}

      {mode !== "unavailable" && (
      <form suppressHydrationWarning className={styles.composer} onSubmit={handleSubmit}>
        <input suppressHydrationWarning
          type="text"
          className={styles.composerInput}
          placeholder={messages.composerPlaceholder}
          aria-label={messages.composerPlaceholder}
          value={draft}
          maxLength={1000}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className={styles.sendButton} disabled={!draft.trim() || pending} aria-label={messages.send}>
          <Icon name="send" size={18} />
        </button>
      </form>
      )}
    </div>
  );
}
