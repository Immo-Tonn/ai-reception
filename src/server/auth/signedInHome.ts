import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findOwnerHomeSlug } from "./ownerHome";
import { getCurrentUserSafe } from "./supabaseBusinessAuth";

/**
 * Workspace of the person looking at a public page, or null (signed out, or a client without a
 * business). Public pages must always render, so this never throws.
 */
export async function getSignedInHomeSlug(): Promise<string | null> {
  const user = await getCurrentUserSafe();
  if (!user) return null;
  try {
    return await findOwnerHomeSlug(await createSupabaseServerClient(), user.id);
  } catch {
    return null;
  }
}
