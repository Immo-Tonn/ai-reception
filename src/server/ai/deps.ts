import "server-only";
import { isFeatureEnabled } from "@/lib/config/features";
import { resolveToday } from "@/lib/time/zonedTime";
import { getRateLimiter } from "@/server/ratelimit";
import { getWorkspaceTimeZone } from "@/server/services/finance.service";
import { readAiConfig } from "./config";
import { createOpenAIProvider } from "./openaiProvider";
import { createAiUsageStore } from "./usage";
import { buildAssistantTools } from "./tools";
import type { AssistantDeps } from "./assistant.service";

/** Production wiring of the assistant. */
export function productionAssistantDeps(): AssistantDeps {
  const config = readAiConfig();
  return {
    config,
    featureEnabled: isFeatureEnabled("ai"),
    provider: () => {
      if (!config) throw new Error("ai not configured");
      return createOpenAIProvider(config);
    },
    limiter: getRateLimiter(),
    usage: createAiUsageStore(),
    buildTools: buildAssistantTools,
    async context(session) {
      const timeZone = await getWorkspaceTimeZone(session);
      return { today: resolveToday(new Date(), timeZone), timeZone };
    },
  };
}
