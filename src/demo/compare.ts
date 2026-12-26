import { demoState } from "./state.ts";

/** A completed run beside an attempt with no run, for the comparison tests. */
export function comparisonFixture() {
  const state = demoState();
  const search = state.workspaces.filter(w => w.id.startsWith("w_search_"));
  search[0]!.tests = {
    id: "search-test", command: "bun test", at: search[0]!.agent.since, by: "agent",
    state: "passed", totals: { passed: 8, failed: 0, skipped: 1 },
  };
  return { state, search };
}
