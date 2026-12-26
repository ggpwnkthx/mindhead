import { expect, spyOn, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { demoState } from "../../src/demo/state.ts";
import { nowLines, nowOf } from "../../src/shared/now.ts";
import type { AppState, Workspace } from "../../src/shared/types.ts";
import { standIn } from "./fake-store.ts";

const now = Date.UTC(2026, 0, 1);
const app: AppState = demoState({ now });
standIn({ useApp: () => app });
const { RightNow } = await import("../../src/web/ui/right-now.tsx");

const of = (id: string) => app.workspaces.find((w) => w.id === id)!;
function shown(w: Workspace | undefined, at = now): string {
  const clock = spyOn(Date, "now").mockReturnValue(at);
  try { return renderToStaticMarkup(<RightNow w={w} />); } finally { clock.mockRestore(); }
}

test("it says what a running agent does, and the times go on with the clock alone", () => {
  const html = shown(of("w_checkout"));
  for (const text of ["What is it doing?", "<li>Waiting for the end-to-end tests… (39m 12s · ↓ 41.8k tokens)</li>", "<li>on `sleep 590` for 9m</li>", "<li>last output 9m ago</li>", "<li>2 files, +"]) expect(html).toContain(text);
  expect(shown(of("w_checkout"), now + 60_000)).toContain("<li>on `sleep 590` for 10m</li>");
});

test("what comes out of a workspace is text", () => {
  const w = of("w_checkout");
  expect(shown({ ...w, vitals: { ...w.vitals!, status: { text: "<img src=x>…", at: now } } })).toContain("<li>&lt;img src=x&gt;…</li>");
});

test("nothing for one that doesn't run", () => {
  expect(shown(of("w_flaky"))).toBe("");
  expect(shown(of("w_ota"))).toBe("");
  expect(shown(undefined)).toBe("");
});

test("every agent at work in the demo has a status line, a command and what it changed", () => {
  const busy = app.workspaces.filter((w) => w.state === "running" && w.agent.state === "working");
  expect(busy.length).toBeGreaterThan(2);
  for (const w of busy) expect(nowLines(nowOf(w, now))).toHaveLength(4);
});
