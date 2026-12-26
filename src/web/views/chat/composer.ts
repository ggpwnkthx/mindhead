/** Putting something into the message box of an agent from somewhere else: a quote, an element that was picked, the path of a picture. */

import { workspacePath } from "../../route.ts";
import { openTab } from "../kit.ts";

/** How long to wait for the box, when the tab that has it has to be opened first. */
const PATIENCE_MS = 3000;

/** What a box has after something was put into it: on a line of its own, below what was there. */
export function withInserted(before: string, text: string): string {
  return before.trim() ? `${before.replace(/\s+$/, "")}\n\n${text}` : text;
}

/** Somebody's words, to answer to. */
export const quoted = (text: string) => `${text.trim().split("\n").map((l) => `> ${l}`.trimEnd()).join("\n")}\n\n`;

/** There is one box on the page of an agent, whatever tab is in front. */
const box = () => document.querySelector<HTMLTextAreaElement>(".queue form.say textarea");

/**
 * Insert this text into the message box of an agent, for the person to go on
 * with. Nothing is sent. An attachment is the path of its file in the workspace.
 *
 * The box (MessageBox in queue.tsx) keeps its text to itself, so this types
 * into it as a browser would. Should the box get a way in of its own, this is
 * the only place that has to know.
 */
export function insertIntoComposer(workspaceId: string, text: string): void {
  // The page of another agent has a box too, which isn't the one.
  const here = location.hash.replace(/^#/, "") === workspacePath(workspaceId);
  if (here && type(box(), text)) return;
  // On a phone only the terminal and the chat have one.
  openTab(workspaceId, { tab: "chat" });
  const since = Date.now();
  // Not before the next turn of the page: the box that is there now may be another agent's.
  const again = () => { if (!type(box(), text) && Date.now() - since < PATIENCE_MS) setTimeout(again, 50); };
  setTimeout(again, 100);
}

function type(area: HTMLTextAreaElement | null, text: string): boolean {
  if (!area) return false;
  // React doesn't notice what is written to `value` directly, only what goes through the element's own setter.
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, withInserted(area.value, text));
  area.dispatchEvent(new Event("input", { bubbles: true }));
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
  area.scrollTop = area.scrollHeight;
  return true;
}
