import "server-only";
import { notFound } from "next/navigation";
import { findWorkspaceConfig } from "@/features/workspace/registry";
import { getWorkspaceBranding } from "@/features/branding/demoData";
import type { WorkspaceBranding } from "@/features/branding/types";
import { defaultBookingRules } from "@/features/scheduling/types";
import type { ServiceDefinition } from "@/features/services/types";
import type { StaffMember } from "@/features/staff/types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadPublicCatalog, type PublicProfile } from "./publicBooking.service";

export interface PublicPageData {
  branding: WorkspaceBranding;
  services: ServiceDefinition[];
  staff: StaffMember[];
  /** Real businesses only; demo presets have none. */
  profile?: PublicProfile;
  /** IANA zone of the business; real workspaces only (demo presets: browser-local). */
  timezone?: string;
  /** How many days ahead this business takes online bookings (the server enforces it). */
  maxHorizonDays: number;
}

const DEFAULT_COLOR = "#6a4fd6";

/**
 * Everything the public booking page (and the embed) needs about a workspace.
 * Demo workspaces: built-in preset, no backend. Any other slug: the database
 * (public-safe facts only, via the guest catalog function). Unknown slug, or a
 * real slug while Supabase is not configured: 404 — never another business's
 * catalog.
 */
export async function loadPublicPageData(slug: string): Promise<PublicPageData> {
  const demo = findWorkspaceConfig(slug);
  if (demo) return { branding: getWorkspaceBranding(slug), services: demo.services, staff: demo.staff, maxHorizonDays: defaultBookingRules.maxHorizonDays };

  if (!isSupabaseConfigured()) notFound();
  const catalog = await loadPublicCatalog({ admin: createSupabaseAdminClient() }, slug).catch((err: unknown) => {
    // A backend failure must not look like "no such business"
    // in the dev console. The visitor still gets a plain 404; only the server log names the cause.
    console.error(`[booking] could not load the public catalog for "${slug}":`, err instanceof Error ? `${err.name}: ${err.message}` : err);
    return null;
  });
  if (!catalog) notFound();

  return {
    branding: {
      businessName: catalog.workspace.name,
      logoInitial: [...catalog.workspace.name][0]?.toUpperCase() ?? "S",
      primaryColor: DEFAULT_COLOR,
    },
    services: catalog.services,
    staff: catalog.staff,
    profile: catalog.profile,
    timezone: catalog.workspace.timezone,
    maxHorizonDays: catalog.rules.maxHorizonDays,
  };
}
