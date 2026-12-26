/**
 * The parts of a page, for the keyboard: the navigation, the tabs, the content
 * and the box to write in. Each says so with `data-part`. Tab belongs to the
 * terminal, so there is a key of its own to get from one to the next.
 */

const CAN = "a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]";

const canBe = (el: HTMLElement) => el.tabIndex >= 0 && el.getClientRects().length > 0;

const partOf = (el: Element | null) => el?.closest("[data-part]");

/** Where the keyboard goes in each part: to what is chosen in it, or else to the first thing there is. A part within a part has its own. */
function stops(): { part: Element; first: HTMLElement }[] {
  return [...document.querySelectorAll("[data-part]")].flatMap((part) => {
    const all = [...part.querySelectorAll<HTMLElement>(CAN)].filter((el) => partOf(el) === part && canBe(el));
    const first = all.find((el) => el.matches("[aria-current]:not([aria-current=false]), [aria-selected=true], [aria-checked=true]")) ?? all.find((el) => el.matches(".table-open")) ?? all[0];
    return first ? [{ part, first }] : [];
  }).sort((a, b) => (a.first.compareDocumentPosition(b.first) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** On to the next part, and after the last to the first. */
export function nextPart(): void {
  const all = stops();
  const at = all.findIndex(({ part }) => part === partOf(document.activeElement));
  all[(at + 1) % all.length]?.first.focus();
}

/** Into the page that was just opened, unless something in it has the keyboard already. */
export function enterPage(): void {
  const now = document.activeElement;
  if (now && now !== document.body && now.closest("main, dialog")) return;
  stops().find(({ part }) => part.getAttribute("data-part") !== "nav")?.first.focus();
}
