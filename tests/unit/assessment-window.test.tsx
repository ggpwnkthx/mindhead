/** What the window says about an assessment: in the Inbox, at a task and in a project's settings. */

import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { demoPublicSkill, demoWish } from "../../src/demo/public-skills.ts";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, SkillAssessment } from "../../src/shared/types.ts";
import { standIn } from "./fake-store.ts";

let shown: AppState = demoState();
standIn({ useApp: () => shown });
const { Assessed, SkillContent } = await import("../../src/web/public-skill.tsx");
const { CrewRows } = await import("../../src/web/agent-settings.tsx");
const { whyWaiting } = await import("../../src/web/views/board-model.ts");

const words = (html: string) => html.replace(/<[^>]*>/g, "").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
const with_ = (patch: Partial<SkillAssessment>) => { const state = demoState(); Object.assign(state.assessments[0]!, patch); return state; };

test("a finding has its place, its quote and who found it, and markup in it stays text", () => {
  shown = with_({ findings: [{ kind: "sends", file: "scripts/audit.sh", line: 2, quote: "<img src=x>", why: "It sends <b>keys</b>." }] });
  const html = renderToStaticMarkup(<Assessed rev={demoWish.rev} waited />);
  expect(words(html)).toContain("Assessment: one thing found");
  expect(words(html)).toContain("By Claude Code with haiku");
  expect(words(html)).toContain("Sends something away, in scripts/audit.sh line 2");
  expect(html).toContain("&lt;img src=x&gt;");
  expect(html).not.toContain("<img");
});

test("nothing found isn't called safe, a failure says why, and one that was never assessed says so", () => {
  shown = with_({ verdict: "nothing", findings: [] });
  expect(words(renderToStaticMarkup(<Assessed rev={demoWish.rev} />))).toContain("nothing found, which doesn't mean that it is safe");
  shown = with_({ verdict: "unclear", findings: [], why: "the model said nothing" });
  expect(words(renderToStaticMarkup(<Assessed rev={demoWish.rev} />))).toMatch(/failed or unclear.*the model said nothing/s);
  shown = { ...demoState(), assessments: [] };
  expect(words(renderToStaticMarkup(<Assessed rev={demoWish.rev} waited />))).toContain("No model has looked at it");
  expect(renderToStaticMarkup(<Assessed rev={demoWish.rev} />)).toBe("");
  // What Mindhead finds by itself is there in any case.
  expect(words(renderToStaticMarkup(<SkillContent look={demoPublicSkill(demoWish.rev)} />))).toContain("What can run");
});

test("a task says that it waits for the assessment, and not for the person", () => {
  const state = { ...demoState(), assessments: [] };
  expect(whyWaiting(state.tasks.find((t) => t.name === "a11y-check")!, state)).toBe(`Waits for the assessment of ${demoWish.id}`);
});

test("the setting is off at first, and recommended next to allow", () => {
  const rows = (crew: object) => { shown = demoState(); const p = shown.projects.find((x) => x.id === "p_shop")!; p.orchestrator = { ...p.orchestrator, assessSkills: undefined, ...crew }; return renderToStaticMarkup(<CrewRows project={p} spots />); };
  const off = rows({ publicSkills: "allow" });
  expect(off).toMatch(/aria-checked="false" aria-label="Assess public skills first"/);
  expect(words(off)).toContain("Recommended, since you aren't asked about any.");
  const on = rows({ publicSkills: "allow", assessSkills: true, assessor: { harness: "codex" } });
  expect(on).toMatch(/aria-checked="true" aria-label="Assess public skills first"/);
  expect(words(on)).not.toContain("Recommended");
  expect(words(on)).toContain("Always this one, with the cheapest of its models");
});
