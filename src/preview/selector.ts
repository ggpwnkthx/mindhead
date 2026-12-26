/** A CSS selector that leads to one element, and still would after small changes to the page. */

/** What people and tests put on elements to find them again. */
const MARKS = ["data-testid", "data-test-id", "data-test", "data-cy", "data-qa"];
/** Says what an element is for, but often not alone. */
const HINTS = ["name", "aria-label", "type", "href", "role"];

/**
 * Made up by a tool, and different after the next build or load: "css-1x2y3z",
 * ":r3:", "Button_root__a8Xk2", "radix-12", "jsx-29384".
 */
export function madeUp(name: string): boolean {
  if (/[:«»]|^\d|\d{3,}|^(css|sc|jsx|radix|headlessui|svelte|emotion|mui|ember|react-aria)-?.*\d/i.test(name)) return true;
  // A hash at the end: letters and digits, or capitals, mixed as no word does.
  const tail = /(?:^|[-_])([a-z0-9]{5,})$/i.exec(name)?.[1];
  return !!tail && ((/\d/.test(tail) && /[a-z]/i.test(tail) && !/^[a-z]+\d{1,2}$/i.test(tail)) || /[a-z][A-Z]{2}|[A-Z][a-z][A-Z]/.test(tail));
}

const quoted = (value: string) => `"${value.replace(/["\\]/g, "\\$&").replace(/\n/g, "\\a ")}"`;

/** As CSS.escape does, for names. */
const escaped = (name: string) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(name) : name.replace(/[^\w-\u0080-\uffff]/g, "\\$&").replace(/^(-?)(\d)/, (_, dash, digit) => `${dash}\\3${digit} `));

/** The ways to name this one element without its surroundings, best first. */
function names(el: Element): string[] {
  const tag = escaped(el.localName);
  const id = el.getAttribute("id");
  const out: string[] = [];
  if (id && !madeUp(id)) out.push(`#${escaped(id)}`);
  for (const mark of MARKS) { const value = el.getAttribute(mark); if (value && value.length < 100) out.push(`[${mark}=${quoted(value)}]`); }
  for (const hint of HINTS) { const value = el.getAttribute(hint); if (value && value.length < 100) out.push(`${tag}[${hint}=${quoted(value)}]`); }
  const classes = [...el.classList].filter((c) => !madeUp(c) && c.length < 40).slice(0, 12);
  for (const c of classes) out.push(`${tag}.${escaped(c)}`);
  if (classes.length > 1) out.push(`${tag}${classes.slice(0, 3).map((c) => `.${escaped(c)}`).join("")}`);
  return out;
}

function place(el: Element): string {
  const tag = escaped(el.localName);
  const same = [...(el.parentElement ?? el.getRootNode() as ParentNode).children].filter((x) => x.localName === el.localName);
  return same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(el) + 1})` : tag;
}

/**
 * `root` is the document, or the shadow root that the element is in. A name that
 * is unique by itself is best. Otherwise it is the way down from the closest
 * element around it that has one, or from the top.
 */
export function selectorFor(el: Element, root: ParentNode): string {
  const alone = (selector: string) => {
    try {
      const found = root.querySelectorAll(selector);
      return found.length === 1 && found[0] === el;
    } catch { return false; }
  };
  const own = names(el);
  for (const name of own) if (alone(name)) return name;

  // The step below each element around it, and whether that is enough of a way.
  let way = place(el);
  // The only one of its kind. "The third in some list" would do as well today, but not for long.
  if (!way.includes(":") && alone(way)) return way;
  for (let up = el.parentElement; up; up = up.parentElement) {
    for (const name of names(up)) {
      for (const short of own) if (alone(`${name} ${short}`)) return `${name} ${short}`;
      if (alone(`${name} > ${way}`)) return `${name} > ${way}`;
    }
    way = `${place(up)} > ${way}`;
    if (up.localName === "body") break;
  }
  return way;
}
