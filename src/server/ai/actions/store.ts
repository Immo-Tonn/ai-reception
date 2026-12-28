import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AiActionKind } from "./types";

export interface PendingActionRow {
  id: string;
  kind: AiActionKind;
  params: unknown;
  expiresAt: string;
}

/**
 * The pending actions (migration 0037). Uses the SIGNED-IN USER's own client, never the service
 * role: Row Level Security makes sure a user only ever touches their own rows in their own workspace.
 */
export interface AiActionStore {
  /** Proposals of this user that can still be confirmed. */
  countOpen(workspaceId: string, userId: string): Promise<number>;
  create(row: { workspaceId: string; userId: string; kind: AiActionKind; params: unknown; ttlSeconds: number }): Promise<{ id: string; expiresAt: string }>;
  /** Atomically moves a still-valid "pending" row to `to` and returns it; `null` if it was already handled, expired or is not the caller's. */
  claim(id: string, workspaceId: string, userId: string, to: "confirmed" | "rejected"): Promise<PendingActionRow | null>;
  markFailed(id: string): Promise<void>;
}

export function createAiActionStore(): AiActionStore {
  return {
    async countOpen(workspaceId, userId) {
      const supabase = await createSupabaseServerClient();
      const { count, error } = await supabase
        .from("ai_pending_actions")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString());
      if (error) throw new Error("ai_pending_actions count failed");
      return count ?? 0;
    },
    async create({ workspaceId, userId, kind, params, ttlSeconds }) {
      const supabase = await createSupabaseServerClient();
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
      const { data, error } = await supabase
        .from("ai_pending_actions")
        .insert({ workspace_id: workspaceId, user_id: userId, kind, params, expires_at: expiresAt })
        .select("id")
        .single();
      if (error || !data) throw new Error("ai_pending_actions insert failed");
      return { id: data.id as string, expiresAt };
    },
    async claim(id, workspaceId, userId, to) {
      const supabase = await createSupabaseServerClient();
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from("ai_pending_actions")
        .update({ status: to, resolved_at: now })
        .eq("id", id)
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId)
        .eq("status", "pending")
        .gt("expires_at", now)
        .select("id, kind, params, expires_at")
        .maybeSingle();
      if (error) throw new Error("ai_pending_actions claim failed");
      return data ? { id: data.id as string, kind: data.kind as AiActionKind, params: data.params, expiresAt: data.expires_at as string } : null;
    },
    async markFailed(id) {
      const supabase = await createSupabaseServerClient();
      await supabase.from("ai_pending_actions").update({ status: "failed" }).eq("id", id).eq("status", "confirmed");
    },
  };
}
