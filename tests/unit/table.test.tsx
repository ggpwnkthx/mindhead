import { expect, test } from "bun:test";
import type { ReactElement } from "react";
import { standIn } from "./fake-store.ts";

const stored: Record<string, unknown> = {};
standIn({ useStored: (key: string, fallback: unknown) => [stored[key] ?? fallback, (value: unknown) => { stored[key] = value; }] });
// The copy of React that the page's own files use, so that hooks work outside a browser.
const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = (await import(server)) as typeof import("react-dom/server");
const { nextOrder, sorted, Table, withPicked } = await import("../../src/web/ui/table.tsx");
type Column<T> = import("../../src/web/ui/table.tsx").Column<T>;

interface Row { id: string; n: number }
const rows: Row[] = [{ id: "pear", n: 2 }, { id: "apple", n: 3 }, { id: "fig", n: 1 }];
const columns: Column<Row>[] = [
  { id: "name", label: "Name", cell: (r) => r.id, sort: (a, b) => a.id.localeCompare(b.id), phone: "title" },
  { id: "count", label: "Count", cell: (r) => <i>{r.n}</i>, sort: (a, b) => a.n - b.n, phone: "side" },
  { id: "note", label: "Note", cell: () => "<b>" },
];
const table = (rest: object = {}): ReactElement => <Table label="Fruit" rows={rows} columns={columns} keyOf={(r) => r.id} href={(r) => `#/f/${r.id}`} empty={<p>No fruit</p>} {...rest} />;
const show = (rest?: object) => renderToStaticMarkup(table(rest)).replace(/<svg.*?<\/svg>/gs, "");
const order = (html: string) => [...html.matchAll(/data-key="(\w+)"/g)].map((m) => m[1]);

test("rows are sorted by a column, either way round, and stay as they came without one", () => {
  const ids = (o: Parameters<typeof sorted<Row>>[2]) => sorted(rows, columns, o).map((r) => r.id);
  expect(ids(null)).toEqual(["pear", "apple", "fig"]);
  expect(ids({ by: "name", down: false })).toEqual(["apple", "fig", "pear"]);
  expect(ids({ by: "count", down: true })).toEqual(["apple", "pear", "fig"]);
  // One that can't be sorted by, or that is gone since somebody picked it.
  expect(ids({ by: "note", down: false })).toEqual(["pear", "apple", "fig"]);
  expect(ids({ by: "gone", down: true })).toEqual(["pear", "apple", "fig"]);
  expect(rows[0]!.id).toBe("pear");
});

test("pressing a name sorts by it, turns it round, and then lets go of it", () => {
  const first = nextOrder(null, "name");
  const second = nextOrder(first, "name");
  expect([first, second, nextOrder(second, "name")]).toEqual([{ by: "name", down: false }, { by: "name", down: true }, null]);
  expect(nextOrder(second, "count")).toEqual({ by: "count", down: false });
});

test("the order somebody picked is kept under the table's name, and the heading says it", () => {
  stored["table.fruit"] = { by: "count", down: true };
  const html = show({ stored: "fruit" });
  expect(order(html)).toEqual(["apple", "pear", "fig"]);
  expect(html).toContain('data-column="count" aria-sort="descending"');
  expect(html).toContain('data-column="name" aria-sort="none"');
  expect(order(show({ stored: "another" }))).toEqual(["pear", "apple", "fig"]);
  expect(order(show())).toEqual(["pear", "apple", "fig"]);
});

test("rows have a box to tick only where something can be done with them", () => {
  expect(show()).not.toContain("checkbox");
  const html = show({ picked: new Set(["fig"]), onPick: () => {} });
  expect([...html.matchAll(/type="checkbox"/g)]).toHaveLength(rows.length + 1);
  expect([...html.matchAll(/checked=""/g)]).toHaveLength(1);
  expect(html).toMatch(/data-key="fig" aria-selected="true"/);
  expect(html).toMatch(/data-key="pear" aria-selected="false"/);
  // With all of them ticked, so is the one above them.
  expect([...show({ picked: new Set(rows.map((r) => r.id)), onPick: () => {} }).matchAll(/checked=""/g)]).toHaveLength(rows.length + 1);
});

test("ticking adds and takes away, and leaves alone what isn't in sight", () => {
  const picked = new Set(["hidden", "fig"]);
  expect([...withPicked(picked, ["pear", "apple"], true)].sort()).toEqual(["apple", "fig", "hidden", "pear"]);
  expect([...withPicked(picked, ["fig", "pear"], false)]).toEqual(["hidden"]);
  expect([...picked]).toEqual(["hidden", "fig"]);
});

test("it says what it is to a screen reader, whatever the stylesheet makes of it on a phone", () => {
  const html = show();
  const count = (role: string) => [...html.matchAll(new RegExp(`role="${role}"`, "g"))].length;
  expect(html).toContain('role="table" aria-label="Fruit"');
  expect({ row: count("row"), head: count("columnheader"), cell: count("cell") }).toEqual({ row: rows.length + 1, head: columns.length, cell: rows.length * columns.length });
  // One link for each row, and the way to sort is a button.
  expect([...html.matchAll(/<a class="table-open" href="#\/f\/\w+"/g)]).toHaveLength(rows.length);
  expect([...html.matchAll(/<th[^>]*><button type="button">/g)]).toHaveLength(2);
  expect(html).toContain("&lt;b&gt;");
});

test("without rows there is what is said instead", () => {
  expect(show({ rows: [] })).toBe("<p>No fruit</p>");
});
