/** SSH keys in the window: the list, making one, its hosts, who has it and deleting it. The calls are the demo's; what the controller does is in ssh-keys.test.ts. */

import { beforeEach, expect, test } from "bun:test";
import { demoApi } from "../../src/demo/api.ts";
import { DemoBackend } from "../../src/demo/backend.ts";
import { demoState } from "../../src/demo/state.ts";
import { type FakeElement, openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let api = demoApi(new DemoBackend(state), 1);
let calls: { method: string; p: unknown }[] = [];
let toasts: string[] = [];
let copied: string[] = [];
standIn({
  useApp: () => state, useClock: () => {}, toast: (text: string) => void toasts.push(text), message: (err: Error) => err.message,
  rpc: async (method: string, p: unknown) => { calls.push({ method, p }); return (api as unknown as Record<string, (p: unknown) => unknown>)[method]!(p); },
  attempt: async (job: () => Promise<unknown>, done?: string | ((r: unknown) => string)) => {
    try {
      const value = await job();
      if (done) toasts.push(typeof done === "string" ? done : done(value));
      return { ok: true, value };
    } catch (err) {
      toasts.push((err as Error).message);
      return { ok: false };
    }
  },
});
const page = openPage();
page.give("navigator", { clipboard: { writeText: async (text: string) => void copied.push(text) } });
const { ProjectSshKeys, SshKeys, WorkspaceSshKeys } = await import("../../src/web/ssh-keys.tsx");

beforeEach(() => {
  state = demoState();
  api = demoApi(new DemoBackend(state), 1);
  calls = [];
  toasts = [];
  copied = [];
});

const key = (name = "deploy-shop") => state.sshKeys.find((k) => k.name === name)!;
/** What the controller keeps to itself, put where the window could find it if it looked. */
const SECRET = "MC4CAQAwBQYDK2VwBCIEIprivatehalf";
const withSecrets = () => { for (const k of state.sshKeys) Object.assign(k, { private: SECRET }); };
/** All that is on the page, what is written in fields and said in attributes too. */
const drawn = () => [page.text(), ...page.all("*").flatMap((e) => [(e as FakeElement & { value?: string }).value, e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("data-tip")])].join("\n");
const card = (name: string) => page.all(".ssh-key").find((c) => c.querySelector("h2")!.textContent === name)!;
const field = (label: string) => page.all("label").find((l) => l.querySelector("span")!.textContent === label)!.querySelector("input, textarea")!;
const methods = () => calls.map((c) => c.method);

test("each key with what it is for, its hosts, who has it and its last use, and nothing private", async () => {
  withSecrets();
  await page.show(() => <SshKeys />);
  const shop = card("deploy-shop").textContent;
  for (const said of ["Push release tags", "git@github.com:22", "deploy@staging.example.com:2222", key().hosts[0]!.hostKeys[0]!.fingerprint, "storefront", "4m ago by checkout"]) expect(shop).toContain(said);
  const reports = card("read-only-reports-from-the-old-server").textContent;
  for (const said of ["Nobody", "Never", "None named"]) expect(reports).toContain(said);
  expect(drawn()).toContain(key().publicKey);
  expect(drawn()).toContain('restrict,command="/path/to/deploy"');
  expect(drawn()).not.toContain(SECRET);
});

test("the record of uses is read when it is opened, with agents that are gone", async () => {
  await page.show(() => <SshKeys />);
  expect(methods()).toEqual([]);
  const record = card("deploy-shop").querySelectorAll("details").find((d) => d.querySelector("summary")!.textContent === "Record of uses")!;
  Object.assign(record, { open: true });
  await page.redraw();
  const toggle = { type: "toggle", bubbles: false, cancelBubble: false, preventDefault: () => {}, stopPropagation: () => {} };
  const { act } = await import("react");
  await act(async () => { record.dispatchEvent(toggle as never); });
  expect(calls).toEqual([{ method: "sshKey.log", p: { name: "deploy-shop" } }]);
  expect(record.querySelectorAll("li").length).toBe(3);
  expect(record.textContent).toContain("release-notes (gone)");
  expect(record.querySelector("a")!.getAttribute("href")).toBe("#/w/w_checkout");
});

test("a key that is made shows its public half, ready to copy, with what to limit", async () => {
  await page.show(() => <SshKeys />);
  await page.click(page.button("Make a key"));
  await page.type(field("Name"), "backup");
  await page.type(field("What it is for"), "Fetch the nightly backup");
  await page.click(page.button("Make the key"));
  expect(calls).toEqual([{ method: "sshKey.add", p: { name: "backup", note: "Fetch the nightly backup" } }]);
  expect(toasts).toEqual(["Made backup. Its public half is shown with it"]);
  const made = card("backup");
  // Not folded away, and the keyboard is on the way to copy it.
  expect(made.querySelector('textarea[aria-label="Public half of backup"]')!.closest("details")).toBeNull();
  expect((made.querySelector("textarea") as FakeElement & { value: string }).value).toBe(key("backup").publicKey);
  expect(made.textContent).toContain("a deploy key for one repository");
  expect(page.document.activeElement).toBe(page.button("Copy the public half of backup"));
  await page.click(page.document.activeElement);
  expect(copied).toEqual([key("backup").publicKey]);
});

test("a name that is taken is said, and the form stays", async () => {
  await page.show(() => <SshKeys />);
  await page.click(page.button("Make a key"));
  await page.type(field("Name"), "deploy-shop");
  await page.click(page.button("Make the key"));
  expect(toasts).toEqual(['there is an SSH key "deploy-shop" already']);
  expect(page.all('form[aria-label="A new SSH key"]').length).toBe(1);
});

const lookFor = async (host: string, port = "", user = "") => {
  await page.click(page.button("Add a host to deploy-shop"));
  await page.type(field("Host"), host);
  if (port) await page.type(field("Port"), port);
  if (user) await page.type(field("User"), user);
  await page.click(page.button("Look for its keys"));
};

test("a host's keys are kept only after they are confirmed", async () => {
  await page.show(() => <SshKeys />);
  await lookFor("db.example.com", "2200", "backup");
  expect(methods()).toEqual(["sshKey.host.look"]);
  const found = page.get(".ssh-found");
  // The keyboard is on what was found, not on the button that keeps it.
  expect(page.document.activeElement).toBe(found);
  expect(found.textContent).toContain("What answers at backup@db.example.com:2200 has these keys");
  expect(found.textContent).toMatch(/SHA256:\S+/);
  expect(found.textContent).toContain("Compare them with what the service itself says");
  await page.click(page.button("They match, keep them"));
  expect(methods()).toEqual(["sshKey.host.look", "sshKey.host.put"]);
  expect(calls[1]!.p).toMatchObject({ name: "deploy-shop", host: "db.example.com", port: 2200, user: "backup", hostKeys: [expect.stringMatching(/^ssh-ed25519 AAAA/)] });
  expect(toasts).toEqual(["deploy-shop is for backup@db.example.com:2200 now"]);
  expect(card("deploy-shop").textContent).toContain("backup@db.example.com:2200");
  expect(page.all(".ssh-add").length).toBe(0);
});

test("refused keys are not kept, and neither are ones found for what was changed since", async () => {
  await page.show(() => <SshKeys />);
  const before = structuredClone(key().hosts);
  await lookFor("db.example.com");
  await page.type(field("Host"), "other.example.com");
  expect(page.all(".ssh-found").length).toBe(0);
  await page.click(page.button("Look for its keys"));
  await page.click(page.button("Don't keep them"));
  expect(toasts).toEqual(["Nothing was kept"]);
  expect(methods()).not.toContain("sshKey.host.put");
  expect(key().hosts).toEqual(before);
  expect(page.document.activeElement).toBe(page.button("Add a host to deploy-shop"));
});

test("other keys than the ones kept are pointed out, and a host that says nothing is too", async () => {
  await page.show(() => <SshKeys />);
  key().hosts[0]!.hostKeys[0]!.fingerprint = "SHA256:what-it-was-before";
  await lookFor("github.com");
  expect(page.get(".ssh-found").textContent).toContain("These aren't the ones kept for this host");
  await page.click(page.button("Don't keep them"));
  await lookFor("nothing.invalid");
  expect(page.get('.notice[role="alert"]').textContent).toContain("gave no host key");
  expect(page.all(".ssh-found").length).toBe(0);
});

test("a host is removed", async () => {
  await page.show(() => <SshKeys />);
  await page.click(page.button("Remove git@github.com:22 from deploy-shop"));
  expect(calls).toEqual([{ method: "sshKey.host.delete", p: { name: "deploy-shop", host: "github.com", port: 22 } }]);
  expect(key().hosts.map((h) => h.host)).toEqual(["staging.example.com"]);
  expect(toasts[0]).toContain("It still opens it, if its public half is there");
});

test("a key is shared with a project and taken back", async () => {
  await page.show(() => <SshKeys />);
  const atlas = state.projects.find((p) => p.id === "p_atlas")!.name;
  const pick = () => card("deploy-shop").querySelector(".pick")!;
  const tick = async () => { await page.click(page.button(atlas)); };
  await page.click(pick());
  await tick();
  expect(calls[0]).toEqual({ method: "sshKey.share", p: { name: "deploy-shop", projectId: "p_atlas", on: true } });
  expect(key().projects).toEqual(["p_shop", "p_atlas"]);
  expect(toasts[0]).toStartWith(`Every agent of ${atlas} can use deploy-shop now`);
  await page.redraw();
  expect(pick().getAttribute("aria-label")).toContain(atlas);
  await tick();
  expect(calls[1]!.p).toEqual({ name: "deploy-shop", projectId: "p_atlas", on: false });
  expect(toasts[1]).toStartWith(`Agents of ${atlas} can't use deploy-shop any more.`);
  expect(key().projects).toEqual(["p_shop"]);
});

/** What the controller answers instead of the demo. */
const answer = (method: string, extra: object) => {
  const own = (api as unknown as Record<string, (p: unknown) => object>)[method]!;
  Object.assign(api, { [method]: (p: unknown) => ({ ...own(p), ...extra }) });
};
const FAILED = { failed: [{ workspace: "checkout", why: "its network couldn't be changed: no space left on device" }] };

test("a change that didn't get to an agent, or never will, isn't told as if it did", async () => {
  await page.show(() => <SshKeys />);
  const reports = "read-only-reports-from-the-old-server";
  const shop = state.projects.find((p) => p.id === "p_shop")!.name;
  const notice = () => card(reports).querySelector(".notice")?.textContent;
  const tick = async () => { await page.click(page.button(shop)); await page.redraw(); };
  answer("sshKey.share", { ...FAILED, without: [{ workspace: "search", why: "it was started by an older Mindhead. Stop it and start it again" }] });
  await page.click(card(reports).querySelector(".pick")!);
  await tick();
  expect(toasts).toEqual([`Shared ${reports} with ${shop}, but not every agent can use it yet: not search and checkout`]);
  expect(notice()).toContain("Not search: it was started by an older Mindhead. Stop it and start it again.");
  expect(notice()).toContain("Not checkout: its network couldn't be changed: no space left on device.");
  expect(notice()).not.toContain("Taken back");

  answer("sshKey.share", { ...FAILED, without: [] });
  await tick();
  expect(toasts[1]).toContain("didn't get to checkout, but Mindhead refuses to sign for them");
  expect(notice()).toContain("Mindhead refuses to sign with it for them");
  expect(notice()).toContain("Not checkout: its network");
});

test("a host that didn't get to an agent is said, too, and so is a deleted key", async () => {
  await page.show(() => <SshKeys />);
  for (const method of ["sshKey.host.put", "sshKey.host.delete", "sshKey.delete"]) answer(method, FAILED);
  await lookFor("db.example.com");
  await page.click(page.button("They match, keep them"));
  expect(toasts[0]).toBe("deploy-shop is for db.example.com:22 now, but not yet at checkout");
  expect(card("deploy-shop").querySelector(".notice")!.textContent).toContain("Not checkout: its network couldn't be changed");
  await page.click(page.button("Remove db.example.com:22 from deploy-shop"));
  expect(toasts[1]).toContain("didn't get to checkout yet");
  await page.click(page.button("Delete deploy-shop"));
  await page.click(page.button("Delete"));
  expect(toasts[2]).toContain("didn't get to checkout, but Mindhead refuses to sign for them");
});

test("an agent whose project has a key that it can't use says why", async () => {
  const w = state.workspaces.find((x) => x.id === "w_checkout")!;
  w.sshKeysWhy = "it was started by an older Mindhead. Stop it and start it again";
  await page.show(() => <WorkspaceSshKeys w={w} />);
  expect(page.text()).toContain("Its project has this one, but it was started by an older Mindhead. Stop it and start it again.");
  expect(page.text()).toContain("1 shared with its project");
  expect(page.text()).not.toContain("It can log in with these");
});

test("running agents that don't get a shared key are named", async () => {
  await page.show(() => <SshKeys />);
  const project = state.workspaces.find((w) => w.state === "unreachable")!;
  await page.click(card("read-only-reports-from-the-old-server").querySelector(".pick")!);
  await page.click(page.button(state.projects.find((p) => p.id === project.projectId)!.name));
  await page.redraw();
  expect(card("read-only-reports-from-the-old-server").querySelector(".notice")!.textContent).toContain(`Not ${project.name}: it can't be reached right now`);
});

test("deleting asks first, and says which projects lose the key", async () => {
  await page.show(() => <SshKeys />);
  await page.click(page.button("Delete deploy-shop"));
  expect(page.get("dialog").textContent).toContain("Agents of storefront lose it at once");
  await page.click(page.button("Cancel"));
  expect(methods()).toEqual([]);
  await page.click(page.button("Delete deploy-shop"));
  await page.click(page.button("Delete"));
  expect(calls).toEqual([{ method: "sshKey.delete", p: { name: "deploy-shop" } }]);
  await page.redraw();
  await page.pass(10);
  expect(page.all(".ssh-key").length).toBe(1);
  expect(page.document.activeElement).toBe(page.button("Make a key"));
});

test("a project and an agent show the keys they have, by name and what for", async () => {
  withSecrets();
  await page.show(() => <ProjectSshKeys projectId="p_shop" />);
  expect(page.text()).toBe(`deploy-shop: ${key().note}`);
  await page.show(() => <ProjectSshKeys projectId="p_atlas" />);
  expect(page.text()).toStartWith("None.");

  const w = state.workspaces.find((x) => x.id === "w_checkout")!;
  await page.show(() => <WorkspaceSshKeys w={w} />);
  expect(page.text()).toContain("deploy-shop");
  expect(page.text()).toContain(key().note!);
  expect(page.text()).not.toContain("read-only-reports");
  expect(page.get("a").getAttribute("href")).toBe("#/settings/ssh-keys");
  expect(drawn()).not.toContain(SECRET);

  // A host that logins are kept off gets none.
  state.hosts.find((h) => h.id === w.hostId)!.logins = false;
  await page.redraw();
  expect(page.all(".list").length).toBe(0);
});
