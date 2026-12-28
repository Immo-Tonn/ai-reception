import "server-only";
import { isFeatureEnabled } from "@/lib/config/features";
import { resolveToday } from "@/lib/time/zonedTime";
import { getRateLimiter } from "@/server/ratelimit";
import { getWorkspaceTimeZone } from "@/server/services/finance.service";
import { readAiConfig } from "./config";
import { createOpenAIProvider } from "./openaiProvider";
import { createAiUsageStore } from "./usage";
import { buildAssistantTools } from "./tools";
import { createAiActionStore } from "./actions/store";
import type { AssistantDeps } from "./assistant.service";
import type { PublicAssistantDeps } from "./publicAssistant.service";
import { buildPublicTools } from "./tools/publicTools";
import { getPublicBookingDeps } from "@/server/booking/deps";
import { loadPublicCatalog } from "@/server/booking/publicBooking.service";

/** Production wiring of the assistant. */
export function productionAssistantDeps(): AssistantDeps {
  const config = readAiConfig();
  const actionsEnabled = isFeatureEnabled("ai_actions");
  return {
    config,
    featureEnabled: isFeatureEnabled("ai"),
    provider: () => {
      if (!config) throw new Error("ai not configured");
      return createOpenAIProvider(config);
    },
    limiter: getRateLimiter(),
    usage: createAiUsageStore(),
    actionsEnabled,
    buildTools: (session, onCard) => buildAssistantTools(session, actionsEnabled ? { store: createAiActionStore(), onCard } : undefined),
    async context(session) {
      const timeZone = await getWorkspaceTimeZone(session);
      return { today: resolveToday(new Date(), timeZone), timeZone };
    },
  };
}

/** Production wiring of the customer-facing assistant (public catalog through the guest-booking service-role functions). */
export function productionPublicAssistantDeps(): PublicAssistantDeps {
  const config = readAiConfig();
  const booking = getPublicBookingDeps();
  return {
    config,
    featureEnabled: isFeatureEnabled("ai_public"),
    provider: () => {
      if (!config) throw new Error("ai not configured");
      return createOpenAIProvider(config);
    },
    limiter: booking.rateLimiter,
    usage: createAiUsageStore(),
    loadCatalog: (slug) => loadPublicCatalog(booking, slug),
    buildTools: (catalog, proposals) => buildPublicTools(catalog, booking, proposals),
  };
}
