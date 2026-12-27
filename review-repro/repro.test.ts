/**
 * What is typed into an agent goes in once, and isn't lost: over an answer that
 * comes too late, a link that breaks and a workspace that is restarted (#77).
 * The controller, the protocol, the supervisor and the terminal are the real
 * ones. Only the container is not, nor the checkpoint, which takes as long as a
 * test wants.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../tests/home.ts";
import { Deliveries } from "../src/guest/deliveries.ts";
import { Supervisor } from "../src/guest/supervisor.ts";
import { Terminal } from "../src/guest/terminals.ts";
import { Peer } from "../src/shared/protocol.ts";
import type { ProjectConfig, WorkspaceConfig } from "../src/shared/types.ts";
import type { Controller as ControllerType } from "../src/core/controller.ts";

const { Controller } = await import("../src/core/controller.ts");

const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "crush", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const config: WorkspaceConfig = { id: "w11111", name: "api", projectId: project.id, hostId: "local", harness: "crush", branch: "mindhead/api", base: "0".repeat(40), nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, prompt: "Build the API" };

// How long a terminal has to be quiet at a start isn't what this is about.
const { settled } = Terminal.prototype;
beforeAll(() => { Terminal.prototype.settled = function () { return settled.call(this, 80, 5000, 80); }; });
afterAll(() => { Terminal.prototype.settled = settled; });

let app: ControllerType;
/** The supervisor that runs in the workspace now. */
let guest: any;
/** What was written into the agents' terminals, over all restarts. */
let writes: string[];
/** How each agent was started: "continue", or "new". */
let starts: string[];
let started: number;
let home: string;
/** What each new supervisor's checkpoints wait for. */
let checkpoint: () => Promise<void>;
/** The agent shows a prompt as soon as it starts. */
let prompts: boolean;
/** A harness that is told to go on with its conversation gives up. */
let forgets: boolean;
/** A supervisor from before this doesn't know of deliveries, nor tell of the task. */
let old: boolean;
let cut: () => void;
/** Nothing comes back from the workspace any more, though it gets everything. */
let deaf: boolean;

const ws = () => app.workspaces as any;
const live = () => ws().live.get(config.id);
const stored = () => app.store.workspaces.get(config.id)!;
const items = () => app.queue.view(config.id).items.map((m) => m.text);
const flush = () => (app.queue as any).deliver(config.id) as Promise<void>;
const news = () => (app.messenger as any).deliver(config.id) as Promise<void>;
const until = async (what: string, ok: () => boolean | Promise<boolean>) => {
  for (const end = Date.now() + 4000; !(await ok()); await Bun.sleep(5)) if (Date.now() > end) throw new Error(`never: ${what}; written: ${writes.join(" ")}`);
};
const slow = () => { const gate = Promise.withResolvers<void>(); const reached = Promise.withResolvers<void>(); checkpoint = () => { reached.resolve(); return gate.promise; }; return { reached: reached.promise, over: () => { checkpoint = async () => {}; gate.resolve(); } }; };
/** Its harness has nothing to do, for long enough. */
const idle = () => {
  guest.status.blocked = false;
  guest.status.set("idle");
  guest.status.since = Date.now() - 10_000;
  live().agent = { state: "idle", since: Date.now() - 10_000 };
};
const typedOnce = (text: string) => [JSON.stringify(text), '"\\r"'];

/** A link to the supervisor that runs now. */
function link(events: any) {
  const s = guest;
  const from: any = { controller: true, attached: new Map(), tunnels: new Map(), socket: { destroyed: false } };
  let open = true;
  const here = new Peer((data) => { const copy = data.slice(); queueMicrotask(() => open && there.feed(copy)); }, { onEvent: (event, data) => { if (event === "told") events?.told(data.task); if (event === "terminals") events?.terminals(data); if (event === "agent") live().agent = data; } });
  const there = new Peer((data) => { const copy = data.slice(); queueMicrotask(() => open && !deaf && here.feed(copy)); }, { onRequest: (method, p) => s.request(from, method, p) });
  from.peer = there;
  s.connections.add(from);
  cut = () => { open = false; from.socket.destroyed = true; s.connections.delete(from); there.close(); here.close(); };
  const mine = { hello: undefined as any, close: () => cut(), waitUp: async () => {}, retry() {}, call: (method: string, p: any, ms?: number) => {
    if (method === "term.open" && p.kind === "agent") starts.push(p.argv.includes("--continue") ? "continue" : "new");
    return here.call(method, p, ms);
  } };
  return mine;
}

/** The container starts, with the home it had. */
function boot(): void {
  started++;
  guest = new Supervisor({ id: config.id, name: config.name, seed: {} });
  if (!old) guest.deliveries.open(join(home, "typed.json"));
  guest.checkpoint = () => checkpoint();
  const { open, request } = guest;
  if (old) guest.request = (from: unknown, method: string, p: any) => request.call(guest, from, method, { ...p, delivery: undefined });
  // The harness is a program that shows what it gets.
  guest.open = function (p: any) {
    const info = open.call(this, { ...p, cwd: "/", argv: ["bash", "-c", forgets && p.argv.includes("--continue") ? "exit 1" : "stty raw -echo; echo ready; cat"] });
    const t: Terminal = this.terminals.get(p.id);
    const write = t.write.bind(t);
    t.write = (data) => { writes.push(JSON.stringify(String(data))); write(data); };
    if (prompts) this.status.program(t, { state: "blocked", message: "Trust this folder?" });
    return info;
  };
}
/** It ends as a container does: at once, and nothing is said any more. */
function kill(): void {
  if (!guest) return;
  cut?.();
  for (const t of guest.terminals.values()) { t.write = () => {}; t.close(); }
}
/** The link broke, and is there again. */
function reconnect(): void {
  live().link = Object.assign(link(undefined), { hello: live().link.hello });
}

function begin(): void {
  app = new Controller();
  app.changed = () => {};
  const engine = new Proxy({ facts: { nesting: { ok: true } } }, { get: (t: any, name) => (name === "then" ? undefined : t[name] ?? (async () => (name === "networkSubnet" ? "10.0.0.0" : { code: 0, stdout: "" }))) });
  (app.hosts as any).engine = () => engine;
  app.versions.image = async () => ({ tag: "image" }) as any;
  app.logins.give = async () => {};
  app.logins.tidy = (async () => {}) as any;
  app.skills.give = (async () => {}) as any;
  ws().syncRepo = async () => "repo";
  ws().audit = async () => ({ ok: true });
  ws().resumeMs = 0;
  // The controller's own handlers, on a link to the supervisor above.
  const connect = ws().connect;
  ws().connect = function (this: any, w: WorkspaceConfig) {
    const real = connect.call(this, w, { execArgv: () => ["true"] });
    real.close();
    kill();
    boot();
    const mine = link(real.events);
    mine.hello = { ready: true, started, terminals: [], ports: [], agent: { state: "none", since: 1 }, ...(old ? {} : { toldTask: guest.deliveries.task }) };
    live().link = mine;
    real.events.up(mine.hello);
    return mine;
  };
}

beforeEach(() => {
  [writes, starts, started, prompts, forgets, old, deaf, home, guest] = [[], [], 0, false, false, false, false, tempDir("home-"), undefined];
  checkpoint = async () => {};
  begin();
  app.store.projects.put(project);
  app.store.workspaces.put(config);
  ws().live.set(config.id, { state: "stopped", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
});
afterEach(() => {
  kill();
  for (const c of [app.store.queued, app.store.said, app.store.messages, app.store.inbox, app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

/** Up, with its task heard, idle, and nothing written yet that counts. */
async function up(): Promise<void> {
  await app.workspaces.start(config.id);
  await until("its task", () => stored().agentStart?.task?.typed === true && writes.length === 2 && !guest.untold);
  writes.length = 0;
  // Its launch is a while ago.
  app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, at: 1 } });
  idle();
}

/** The agent's harness ends by itself. */
const ends = async () => {
  const { id } = [...guest.terminals.values()].at(-1);
  await live().link.call("term.close", { id });
  await until("it is gone", () => !live().terminals.length);
};
/** Its conversation has begun, so that it is gone on with. */
const talked = () => app.store.workspaces.put({ ...stored(), agentStart: { ...stored().agentStart!, fresh: false } });
const lead = () => app.store.workspaces.put({ ...stored(), role: "orchestrator" });

import { AgentStatus, claudeScreen } from "../src/guest/status.ts";
import { atPrompt } from "../src/shared/prompt.ts";
const RULE = "─".repeat(60);
const box = (text = "", footer = "  ⏸ manual mode on · esc to interrupt") => `❯ do the thing\n● Running it\n${RULE}\n❯ ${text}\n${RULE}\n${footer}`;
const ASK = `${RULE}\n Bash command\n Run it\n╌╌╌╌╌╌╌╌╌╌╌╌\n touch made.txt\n╌╌╌╌╌╌╌╌╌╌╌╌\n Do you want to proceed?\n ❯ 1. Yes\n   2. No\n`;
const PROMPT = `❯ do the thing\n● Running it\n${ASK} tab to amend · esc to cancel`;
/** Somebody has a text in the box that isn't sent. */

test("second force",async()=>{
 await up();lead();talked();await ends();prompts=true;
 console.log((await Promise.all(["a","b"].map(goal=>app.orchestrators.begin(project.id,goal,{force:true})))).map(w=>w.how),items(),writes)
 expect(writes).toEqual(typedOnce("b"))
})
test("two launches",async()=>{
 await up();talked();await ends();prompts=true;
 const open=guest.open;guest.open=function(p:any){const v=open.call(this,p);prompts=false;return v}
 console.log(await Promise.allSettled(["a","b"].map(text=>app.queue.send({workspaceId:config.id,text}))),starts,writes)
 expect(live().terminals.length).toBe(2)
})
test("owed twice",async()=>{
 prompts=true;await app.workspaces.start(config.id);await ends();prompts=false
 await Promise.all(["a","b"].map(text=>app.queue.send({workspaceId:config.id,text})))
 await Bun.sleep(500);expect(writes.sort()).toEqual([...typedOnce(config.prompt!),...typedOnce(config.prompt!)].sort())
})
test("permission identity",()=>{
 const s=new AgentStatus(()=>{},"claude");s.launched("claude")
 const hook=(hook_event_name:string,tool_use_id?:string)=>s.hook("claude",{hook_event_name,tool_use_id,tool_name:"Bash",tool_input:{command:"x"}})
 hook("PreToolUse","old");hook("PreToolUse","new");hook("PermissionRequest","new");hook("PostToolUse","old")
 expect(atPrompt(s)).toBe(false)
})
test("draft rule",()=>{
 const s=new AgentStatus(()=>{},"claude");s.launched("claude");s.hook("claude",{hook_event_name:"PermissionRequest",tool_name:"Bash"});s.screen(PROMPT)
 const shown=ASK+" Send or clear your message to answer\n"+RULE+"\n❯ pasted\n"+RULE+"\n  > quote\n"+RULE
 for(let i=0;i<5;i++)s.screen(shown)
 expect(atPrompt(s)).toBe(false)
})
test("failed then late completion",()=>{
 const s=new AgentStatus(()=>{},"claude");s.launched("claude");s.hook("claude",{hook_event_name:"StopFailure"});s.hook("claude",{hook_event_name:"PostToolUseFailure",tool_name:"Bash"})
 expect(s.state).toBe("working")
})
test("issue overtaken",async()=>{
 await up();lead(); const gate=Promise.withResolvers<any>();app.issues=()=>gate.promise
 const first=app.orchestrators.issues(project.id,[1]);await app.orchestrators.begin(project.id,"later");gate.resolve([{number:1,title:"fix",body:"x",url:"x"}]);await first
 expect(writes[0]).toBe('"later"')
})
test("news can be resent while sending",async()=>{
 await up();const file=join(home,"full");writeFileSync(file,"");guest.deliveries.open(join(file,"typed.json"))
 app.messenger.tell(config.id,"news");const {reached,over}=slow();const automatic=news();await reached
 const row=app.queue.view(config.id).items[0]!
 const manual=app.queue.send({workspaceId:config.id,id:row.id});over();await Promise.all([automatic,manual])
 console.log(writes);expect(writes.length).toBe(4)
})
test("login repeats task",async()=>{
 await up();const at=Date.now()
 app.store.workspaces.put({...stored(),agentStart:{...stored().agentStart!,at,fresh:true}})
 live().agent={state:"waiting",signedOut:true,since:at+1}
 await ends();live().agent={state:"exited",signedOut:true,since:at+2}
 await app.queue.send({workspaceId:config.id,text:"more"});await Bun.sleep(450)
 expect(writes).toEqual(typedOnce(config.prompt!))
})
test("pending notification dropped",()=>{
 const s=new AgentStatus(()=>{},"claude");s.launched("claude");const data={tool_name:"Bash",tool_input:{command:"x"}}
 s.hook("claude",{...data,hook_event_name:"PermissionRequest"})
 s.hook("claude",{hook_event_name:"Notification",notification_type:"permission_prompt",message:"Claude needs your permission to use the network"})
 s.hook("claude",{...data,hook_event_name:"PostToolUse"})
 expect(atPrompt(s)).toBe(false)
})
test("wrong workspace",async()=>{
 await up();app.store.workspaces.put({...config,id:"other",name:"other"});const item=app.queue.add("other","private")
 await app.queue.send({workspaceId:config.id,id:item.id});expect(writes).toEqual(typedOnce("private"));expect(app.store.queued.get(item.id)).toBeUndefined()
})
test("undo after eviction",async()=>{
 await up();deaf=true;app.workspaces.tellMs=220;const item=app.queue.add(config.id,"old");await flush();deaf=false
 const removed=app.queue.delete(item.id)
 for(let i=0;i<501;i++)await guest.deliveries.once("b"+i,async(send:any)=>send(),{asks:ws().asksAbout(config.id)})
 app.queue.putBack(config.id,removed);idle();await flush();expect(writes).toEqual([...typedOnce("old"),...typedOnce("old")])
})
test("other harness completion",()=>{
 const s=new AgentStatus(()=>{},"claude");s.launched("claude");s.screen(PROMPT)
 s.hook("codex",{type:"agent-turn-complete"});expect(atPrompt(s)).toBe(false)
})
test("timeout then moved to second",async()=>{
 await up();lead();app.workspaces.typeMs=120;const {reached,over}=slow()
 const first=app.orchestrators.begin(project.id,"first");await reached;expect((await first).how).toBe("unsure")
 checkpoint=async()=>{};await app.orchestrators.begin(project.id,"second");over();await until("both",()=>writes.length===4)
 expect(writes).toEqual([...typedOnce("second"),...typedOnce("first")])
})
test("short text doubled",async()=>{
 await up();const t=[...guest.terminals.values()][0]
 expect(await t.type("yes",true,(what:string)=>what==="text")).toBe("half")
 expect((await t.visible()).includes("yes")).toBe(true)
 await t.type("yes",true,()=>true);expect(writes).toEqual(['"yes"',...typedOnce("yes")])
})
test("repeated prompt after denial",()=>{
 const s=new AgentStatus(()=>{},"claude");s.launched("claude")
 const hook=(hook_event_name:string,tool_use_id?:string)=>s.hook("claude",{hook_event_name,tool_use_id,tool_name:"Bash",tool_input:{command:"x"}})
 hook("PermissionRequest");hook("PermissionRequest");s.screen(PROMPT);hook("PostToolUseFailure","denied")
 expect(atPrompt(s)).toBe(true);for(let i=0;i<8;i++)s.screen("unknown");expect(atPrompt(s)).toBe(true)
})
test("direct beats first task",async()=>{
 const {reached,over}=slow();await app.workspaces.start(config.id);await reached
 checkpoint=async()=>{};await app.queue.send({workspaceId:config.id,text:"later"});over()
 await until("both",()=>writes.length===4);expect(writes).toEqual([...typedOnce("later"),...typedOnce("Build the API")])
})
test("queue held for unknown",async()=>{
 await up();guest.status.launched("claude");guest.status.screen(PROMPT)
 for(let i=0;i<8;i++)guest.status.screen("unknown")
 await Bun.sleep(5);app.queue.add(config.id,"wait")
 expect(app.queue.view(config.id).held).toContain("terminal")
})
test("same two calls one denial and one unrelated completion",()=>{
 const s=new AgentStatus(()=>{},"claude");s.launched("claude")
 const hook=(hook_event_name:string,tool_use_id?:string)=>s.hook("claude",{hook_event_name,tool_use_id,tool_name:"Bash",tool_input:{command:"x"}})
 hook("PreToolUse","allowed");hook("PreToolUse","denied");hook("PermissionRequest");hook("PreToolUse","pending");hook("PermissionRequest")
 hook("PostToolUseFailure","denied");hook("PostToolUse","allowed");expect(atPrompt(s)).toBe(false)
})
