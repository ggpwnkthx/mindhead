/**
 * JSON as people write it in settings files: with comments and a comma after
 * the last entry, where the file's program allows them. Read as a tree that
 * knows where in the text each thing is, so that one entry can be put in,
 * changed or taken out and every other character stays as it was.
 *
 * It is here and not a package: the program for the workspaces is bundled
 * from source wherever Mindhead runs, and each package it needs is one more
 * that has to be installed there before anything starts.
 */

export interface Node {
  type: "object" | "array" | "property" | "string" | "number" | "boolean" | "null";
  /** Where it starts in the text, and how long it is. A property goes from its name to the end of its value. */
  offset: number;
  length: number;
  /** Of an object its properties, of a property its name and its value, of an array its items. */
  children?: Node[];
  parent?: Node;
  /** Of a string, a number, true, false and null. */
  value?: string | number | boolean | null;
}

export type Path = (string | number)[];

export interface Options {
  /** From `//` to the end of the line, and between slash-star and star-slash. */
  comments?: boolean;
  /** A comma after the last property or item. */
  trailingCommas?: boolean;
}

const SPACE = /[ \t\n\r\v\f\u00a0\u1680\u2000-\u200b\u2028\u2029\u202f\u205f\u3000\ufeff]/;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const ESCAPES: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };

/** The tree of a text that is one JSON value and nothing else. Anything that isn't is an error, with the place it was found. */
export function parse(text: string, { comments = false, trailingCommas = false }: Options = {}): Node {
  let at = 0;
  const wrong = (what: string, where = at): never => { throw new SyntaxError(`${what} at character ${where}`); };

  const skip = () => {
    for (;;) {
      const c = text[at];
      if (c !== undefined && SPACE.test(c)) at++;
      else if (c === "/" && (text[at + 1] === "/" || text[at + 1] === "*")) {
        if (!comments) wrong("a comment");
        if (text[at + 1] === "/") {
          while (at < text.length && !/[\n\r\u2028\u2029]/.test(text[at]!)) at++;
        } else {
          const end = text.indexOf("*/", at + 2);
          if (end < 0) wrong("a comment without an end");
          at = end + 2;
        }
      } else return;
    }
  };

  const string = (): Node => {
    const offset = at++;
    let value = "";
    for (;;) {
      const c = text[at];
      if (c === undefined || c === "\n" || c === "\r") return wrong("a string without an end", offset);
      if (c === '"') { at++; break; }
      if (c < " ") wrong("a control character in a string");
      if (c !== "\\") { value += c; at++; continue; }
      const e = text[at + 1];
      if (e === "u") {
        const hex = text.slice(at + 2, at + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) wrong("a wrong \\u in a string");
        value += String.fromCharCode(parseInt(hex, 16));
        at += 6;
      } else if (e !== undefined && e in ESCAPES) { value += ESCAPES[e]; at += 2; }
      else wrong("a wrong \\ in a string");
    }
    return { type: "string", offset, length: at - offset, value };
  };

  const word = (name: string, type: "boolean" | "null", value: boolean | null): Node => {
    if (!text.startsWith(name, at) || /[\w$]/.test(text[at + name.length] ?? "")) wrong("something that isn't a value");
    at += name.length;
    return { type, offset: at - name.length, length: name.length, value };
  };

  const number = (): Node => {
    NUMBER.lastIndex = at;
    const found = NUMBER.exec(text)?.[0];
    if (!found || /[\w$.]/.test(text[at + found.length] ?? "")) return wrong("something that isn't a value");
    at += found.length;
    return { type: "number", offset: at - found.length, length: found.length, value: Number(found) };
  };

  /** What is between the brackets: one thing after another with a comma between. */
  const list = (node: Node, close: string, one: () => Node) => {
    at++;
    node.children = [];
    skip();
    while (text[at] !== close) {
      if (at >= text.length) wrong(`"${close}" is missing`, node.offset);
      const child = one();
      child.parent = node;
      node.children.push(child);
      skip();
      if (text[at] === ",") {
        at++;
        skip();
        if (text[at] === close && !trailingCommas) wrong("a comma before the end");
      } else if (text[at] !== close) wrong(at >= text.length ? `"${close}" is missing` : "a comma is missing");
    }
    at++;
    node.length = at - node.offset;
    return node;
  };

  const property = (): Node => {
    if (text[at] !== '"') wrong("a name in quotes is missing");
    const node: Node = { type: "property", offset: at, length: 0 };
    const name = string();
    skip();
    if (text[at] !== ":") wrong("a colon is missing");
    at++;
    const what = value();
    name.parent = what.parent = node;
    node.children = [name, what];
    node.length = at - node.offset;
    return node;
  };

  /** Depth is limited, so that a file made for it can't use up the stack. */
  let depth = 0;
  const value = (): Node => {
    skip();
    const c = text[at];
    if (c === "{" || c === "[") {
      if (++depth > 200) wrong("too deep");
      const node = c === "{" ? list({ type: "object", offset: at, length: 0 }, "}", property) : list({ type: "array", offset: at, length: 0 }, "]", value);
      depth--;
      return node;
    }
    if (c === '"') return string();
    if (c === "t") return word("true", "boolean", true);
    if (c === "f") return word("false", "boolean", false);
    if (c === "n") return word("null", "null", null);
    if (c === undefined) return wrong("nothing where a value should be");
    return number();
  };

  const root = value();
  skip();
  if (at < text.length) wrong("something after the end");
  return root;
}

export const endOf = (node: Node): number => node.offset + node.length;

/** The value at a path: names for objects, numbers for arrays. Of two properties with one name it is the first. */
export function find(root: Node, path: Path): Node | undefined {
  let node: Node | undefined = root;
  for (const key of path) {
    if (typeof key === "string") {
      if (node.type !== "object") return undefined;
      node = node.children!.find((p) => p.children![0]!.value === key)?.children![1];
    } else {
      if (node.type !== "array") return undefined;
      node = key >= 0 ? node.children![key] : undefined;
    }
    if (!node) return undefined;
  }
  return node;
}

/** What a node says, as JSON.parse would give it. Objects have no prototype, so that no name in a file means anything. */
export function valueOf(node: Node): any {
  if (node.type === "array") return node.children!.map(valueOf);
  if (node.type === "object") {
    const all = Object.create(null);
    for (const p of node.children!) all[p.children![0]!.value as string] = valueOf(p.children![1]!);
    return all;
  }
  if (node.type === "property") return valueOf(node.children![1]!);
  return node.value;
}

const splice = (text: string, from: number, to: number, put: string) => text.slice(0, from) + put + text.slice(to);

/**
 * The text with this value at the path. What is there is replaced, and nothing else is touched.
 * What isn't there is put in as the first property of its object, or at its place in its array (at the end,
 * if the array is shorter), in one line. Objects and arrays on the way that aren't there are made.
 */
export function set(text: string, path: Path, value: unknown, options?: Options): string {
  const root = parse(text, options);
  const rest = [...path];
  let last: string | number | undefined;
  let parent: Node | undefined;
  while (rest.length) {
    last = rest.pop();
    parent = find(root, rest);
    if (parent) break;
    value = typeof last === "string" ? { [last]: value } : [value];
  }
  if (!parent || last === undefined) return splice(text, root.offset, endOf(root), JSON.stringify(value));
  const items = parent.children ?? [];
  const now = JSON.stringify(value);
  if (parent.type === "object" && typeof last === "string") {
    const there = find(parent, [last]);
    if (there) return splice(text, there.offset, endOf(there), now);
    return splice(text, parent.offset + 1, parent.offset + 1, `${JSON.stringify(last)}: ${now}${items.length ? "," : ""}`);
  }
  if (parent.type === "array" && typeof last === "number" && last >= 0) {
    const there = items[last];
    if (there) return splice(text, there.offset, endOf(there), now);
    if (!items.length) return splice(text, parent.offset + 1, parent.offset + 1, now);
    const before = endOf(items.at(-1)!);
    return splice(text, before, before, `,${now}`);
  }
  throw new Error(`Can't put ${typeof last === "number" ? "an item" : "a property"} into what is ${parent.type === "array" || parent.type === "object" ? `an ${parent.type}` : `a ${parent.type}`}`);
}

/** Where the next thing starts that is neither space nor a comment. The text is one that `parse` took. */
function past(text: string, at: number): number {
  for (;;) {
    if (SPACE.test(text[at] ?? "")) at++;
    else if (text.startsWith("//", at)) { while (at < text.length && !/[\n\r\u2028\u2029]/.test(text[at]!)) at++; }
    else if (text.startsWith("/*", at)) at = text.indexOf("*/", at + 2) + 2;
    else return at;
  }
}

/**
 * The text without the property or the item at the path, and without the comma that went with it:
 * the one before it, or for the first one the one after it, with what is up to the next one.
 * The same text if there is none.
 */
export function remove(text: string, path: Path, options?: Options): string {
  if (!path.length) throw new Error("Can't take out all of it");
  const root = parse(text, options);
  const node = find(root, path);
  if (!node) return text;
  // An object holds properties, and the value is in one.
  const entry = node.parent!.type === "property" ? node.parent! : node;
  const parent = entry.parent!;
  const items = parent.children!;
  const i = items.indexOf(entry);
  const next = items[i + 1];
  if (parent.type === "array") {
    // The only one leaves nothing, the last one goes with the comma before it, another one with the comma after it.
    if (items.length === 1) return splice(text, parent.offset + 1, endOf(parent) - 1, "");
    return next ? splice(text, entry.offset, next.offset, "") : splice(text, endOf(items[i - 1]!), endOf(entry), "");
  }
  if (i > 0) return splice(text, endOf(items[i - 1]!), endOf(entry), "");
  if (next) return splice(text, parent.offset + 1, next.offset, "");
  // The only one may have a comma after it, which can't stay alone.
  const comma = past(text, endOf(entry));
  return splice(text, parent.offset + 1, text[comma] === "," ? comma + 1 : endOf(entry), "");
}
