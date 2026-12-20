import type { Instrumentation } from "next";

/** Every uncaught server error (page, route, server action) -> the operator's Telegram. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { notify, serverAlert } = await import("@/server/monitoring/alerts");
  await notify(serverAlert(error, `${context.routePath} (${context.routeType})`));
};
