/** Putting something into the message box of an agent from somewhere else: a quote, an element that was picked, the path of a picture. */

import { addToMessage } from "../../queue.tsx";
import { openTab } from "../kit.ts";

/** Somebody's words, to answer to. */
export const quoted = (text: string) => `${text.trim().split("\n").map((l) => `> ${l}`.trimEnd()).join("\n")}\n\n`;

/**
 * Insert this text into the message box of an agent, for the person to go on
 * with. Nothing is sent. An attachment is the path of its file in the workspace.
 */
export function insertIntoComposer(workspaceId: string, text: string): void {
  // Another agent's page may be open, and on a phone only the terminal and the chat have a box. It has the text once it is there.
  if (!addToMessage(workspaceId, text)) openTab(workspaceId, { tab: "chat" });
}
