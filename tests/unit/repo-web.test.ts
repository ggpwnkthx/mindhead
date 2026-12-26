import { expect, test } from "bun:test";
import type { OriginState, RepoSummary } from "../../src/shared/types.ts";
import { branchStatus, revOf } from "../../src/web/repo.ts";

const counts: RepoSummary = { files: 1, additions: 3, deletions: 2, dirty: true, ahead: 3 };
const commits = [{ id: "abc123456789" }, { id: "def234567890" }, { id: "987abc654321" }];
const head = commits[0]!.id;
const origin: OriginState = { at: 1000, behind: 0 };
const workspace = { branch: "configured", changes: { ...counts, branch: "main", head, rev: "current" }, origin };
const published = (head: string, merged = false): OriginState => ({ ...origin, published: { branch: "mindhead/work", head, merged } });

test("older workspaces still show the configured branch and commit count", () => {
  const old = { branch: "configured", changes: counts };
  const line = branchStatus(old, commits);
  expect(line).toMatchObject({ branch: "configured", ahead: "3 commits" });
  expect(line.publication).toBeUndefined();
  expect(line.unpublished).toBeUndefined();
  expect(line.behind).toBeUndefined();
  expect(branchStatus({ branch: "configured" }).ahead).toBeUndefined();
  expect(revOf(old)).toBe(JSON.stringify(counts));
  expect(revOf({})).toBeUndefined();
  expect(revOf(workspace)).toBe("current");
  expect(revOf({ changes: { ...workspace.changes, rev: "edited" } })).toBe("edited");
});

test("no recorded push means the branch's own commits can be published", () => {
  expect(branchStatus(workspace, commits)).toMatchObject({
    branch: "main", publication: "Not published", unpublished: 3,
  });
});

test("the current head is already published, even with uncommitted changes", () => {
  const w = { ...workspace, origin: published(head) };
  expect(branchStatus(w)).toMatchObject({ publication: "Published as mindhead/work", unpublished: 0 });
  expect(branchStatus(w, commits).publishedIndex).toBe(0);
});

test("the published commit marks the boundary in the log", () => {
  const w = { ...workspace, origin: published(commits[1]!.id) };
  expect(branchStatus(w, commits)).toMatchObject({
    publication: "1 commit not published yet", unpublished: 1, publishedIndex: 1,
  });
});

test("merged work stays merged when there are no newer commits", () => {
  expect(branchStatus({ ...workspace, origin: published(head, true) })).toMatchObject({
    publication: "Merged", unpublished: 0,
  });
  expect(branchStatus({ ...workspace, changes: { ...workspace.changes, ahead: 0 }, origin: published("previous", true) }, [])).toMatchObject({
    publication: "Merged", unpublished: 0,
  });
});

test("new commits after a merge show up as work to publish", () => {
  const w = { ...workspace, origin: published(commits[2]!.id, true) };
  expect(branchStatus(w, commits)).toMatchObject({
    publication: "2 commits not published yet", unpublished: 2, publishedIndex: 2,
  });
  expect(branchStatus({ ...w, changes: { ...w.changes, base: commits[2]!.id, ahead: 2 } }, commits.slice(0, 2))).toMatchObject({
    publication: "2 commits not published yet", unpublished: 2,
  });
});

test("a published head outside the log leaves the unpublished count unknown", () => {
  expect(branchStatus({ ...workspace, origin: published("older") }, commits)).toMatchObject({
    publication: "Last published as mindhead/work", unpublished: undefined, publishedIndex: undefined,
  });
});

test("only a positive behind count shows, with a hint for the agent or orchestrator", () => {
  expect(branchStatus(workspace).behind).toBeUndefined();
  const w = { ...workspace, origin: { ...origin, behind: 4 } };
  expect(branchStatus(w)).toMatchObject({
    behind: "Behind by 4", behindTip: "The agent brings in those commits with mindhead sync or a merge.",
  });
  expect(branchStatus({ ...w, role: "orchestrator" }).behindTip).toContain("The orchestrator");
});

test("an empty checked-out branch means detached HEAD", () => {
  expect(branchStatus({ ...workspace, changes: { ...workspace.changes, branch: "" } }).branch).toBe("detached at abc1234");
});

test("stale origin information comes with the check time and failure reason", () => {
  const w = { ...workspace, origin: { ...published(head), behind: 4, stale: "network unavailable" } };
  expect(branchStatus(w, commits)).toMatchObject({
    publication: "Published as mindhead/work", behind: "Behind by 4",
    stale: { at: 1000, reason: "network unavailable", text: "Origin couldn't be reached" },
  });
});
