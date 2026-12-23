"use client";

import { isPlaceholderStaffName } from "@/features/staff/customerLabel";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Icon } from "@/components/ui";
import type { Locale, Messages } from "@/lib/i18n";
import { formatDate } from "@/lib/i18n/format";
import { newLocalId } from "@/lib/browser";
import { prefillQuery } from "@/features/publicBooking/prefill";
import styles from "./PublicAssistant.module.css";

interface Proposal {
  serviceId: string;
  serviceName: string;
  staffId: string | null;
  staffName: string;
  date: string;
  time: string;
}

interface Msg {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** A notice (error, limit): shown, but never sent back as conversation history. */
  notice?: boolean;
  proposals?: Proposal[];
}

/**
 * Customer-facing booking helper on the public booking page. It answers questions and
 * proposes free times; choosing one reloads the page with the booking form pre-filled
 * (the visitor enters their own details there — never in this chat).
 */
export function PublicAssistant({ workspaceSlug, locale, messages }: { workspaceSlug: string; locale: Locale; messages: Messages["publicAssistant"] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  /** Closes the panel and puts focus back on the launcher that replaces it. */
  function close() {
    flushSync(() => setOpen(false));
    launcherRef.current?.focus();
  }

  async function send(raw: string) {
    const text = raw.trim().slice(0, 1000);
    if (!text || pending) return;
    const userMsg: Msg = { id: newLocalId("user"), role: "user", text };
    const history = [...thread, userMsg].filter((m) => !m.notice).map((m) => ({ role: m.role, content: m.text }));
    setThread((t) => [...t, userMsg]);
    setDraft("");
    setPending(true);
    const notice = (t: string): Msg => ({ id: newLocalId("assistant"), role: "assistant", text: t, notice: true });
    try {
      const response = await fetch("/api/public/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: workspaceSlug, messages: history }),
      });
      if (response.ok) {
        const data = (await response.json()) as { reply?: string; proposals?: Proposal[] };
        const reply = typeof data.reply === "string" && data.reply.trim() ? data.reply : null;
        setThread((t) => [
          ...t,
          reply
            ? { id: newLocalId("assistant"), role: "assistant", text: reply, proposals: Array.isArray(data.proposals) ? data.proposals : [] }
            : notice(messages.errorGeneric),
        ]);
      } else if (response.status === 429) {
        const retry = Number(response.headers.get("Retry-After"));
        setThread((t) => [...t, notice(retry > 0 && retry <= 120 ? messages.tooFast : messages.limitReached)]);
      } else if (response.status === 503) {
        setThread((t) => [...t, notice(messages.unavailable)]);
      } else {
        setThread((t) => [...t, notice(messages.errorGeneric)]);
      }
    } catch {
      setThread((t) => [...t, notice(messages.errorGeneric)]);
    } finally {
      setPending(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ block: "end" }), 0);
    }
  }

  function choose(p: Proposal) {
    setOpen(false);
    router.push(`/book/${encodeURIComponent(workspaceSlug)}?${prefillQuery(p)}`);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft);
  }

  if (!open) {
    return (
      <button ref={launcherRef} type="button" className={styles.launcher} onClick={() => setOpen(true)} aria-label={messages.open}>
        <Icon name="assistant" size={18} />
        <span>{messages.title}</span>
      </button>
    );
  }

  return (
    <section className={styles.panel} role="dialog" aria-label={messages.title}>
      <header className={styles.panelHeader}>
        <strong>{messages.title}</strong>
        <button type="button" className={styles.close} onClick={close} aria-label={messages.close}>
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className={styles.thread} aria-live="polite">
        <div className={`${styles.bubble} ${styles.bubbleAssistant}`}>{messages.intro}</div>
        {thread.map((m) => (
          <div key={m.id} className={m.role === "user" ? styles.rowUser : styles.row}>
            <div className={`${styles.bubble} ${m.role === "user" ? styles.bubbleUser : styles.bubbleAssistant}`}>{m.text}</div>
            {m.proposals?.map((p) => (
              <button key={`${p.serviceId}-${p.date}-${p.time}-${p.staffId}`} type="button" className={styles.proposal} onClick={() => choose(p)}>
                <span className={styles.proposalMain}>
                  {p.serviceName} · {formatDate(new Date(`${p.date}T12:00:00`), locale, { weekday: "short", day: "numeric", month: "short" })} {p.time}
                  {isPlaceholderStaffName(p.staffName) ? "" : ` · ${p.staffName}`}
                </span>
                <span className={styles.proposalAction}>{messages.pick}</span>
              </button>
            ))}
          </div>
        ))}
        {pending && <div className={`${styles.bubble} ${styles.bubbleAssistant}`} role="status">{messages.thinking}</div>}
        {thread.length === 0 && (
          <div className={styles.suggestions}>
            {[messages.suggestion1, messages.suggestion2].map((s) => (
              <button key={s} type="button" className={styles.suggestion} onClick={() => void send(s)}>{s}</button>
            ))}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <p className={styles.notice}>{messages.notice}</p>
      <form suppressHydrationWarning className={styles.composer} onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          suppressHydrationWarning
          type="text"
          className={styles.input}
          aria-label={messages.placeholder}
          placeholder={messages.placeholder}
          value={draft}
          maxLength={1000}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className={styles.send} disabled={!draft.trim() || pending} aria-label={messages.send}>
          <Icon name="send" size={18} />
        </button>
      </form>
    </section>
  );
}
