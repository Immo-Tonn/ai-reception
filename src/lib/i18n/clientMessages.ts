import type { Messages } from "./index";

/**
 * The few text groups that client components read through `useI18n()`. Everything else reaches them
 * as props. The root layout sends these in the visitor's language only: importing the dictionaries
 * in a client file would make every visitor download all four languages (about 100 KB).
 */
export type ClientMessages = Pick<Messages, "common" | "repositoryErrors" | "workspaceSwitcher" | "errorPage">;

export function pickClientMessages(messages: Messages): ClientMessages {
  const { common, repositoryErrors, workspaceSwitcher, errorPage } = messages;
  return { common, repositoryErrors, workspaceSwitcher, errorPage };
}
