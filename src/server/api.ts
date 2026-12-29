/** Every method the UI and the CLI can call: POST /api/<name> with a JSON object. */

import type { Crew, EgressPolicy, HostConfig, ProjectConfig, Protocol, RepoStatus, ReviewNote, Schedule, ServiceCatalog, TakenOut, UsageBias } from "../shared/types.ts";
import type { Controller } from "../core/controller.ts";
import { Activity } from "../core/activity.ts";
import { against } from "../core/against.ts";
import type { ActivityQuery } from "../shared/activity.ts";
import type { Back } from "../shared/organizing.ts";
import type { SkillPick } from "../shared/skills.ts";
import type { FillIn } from "../shared/snippets.ts";
import type { HunkRef } from "../guest/hunks.ts";
import type { Force } from "../shared/prompt.ts";
import { issuePrompt, look } from "../core/forges.ts";
import * as untrusted from "../core/untrusted.ts";

export function createApi(app: Controller) {
  const ws = app.workspaces;
  const activity = new Activity(app);
  return {
    "state": () => app.state(),

    "host.add": (p: { name?: string; target: string; port?: number; identityFile?: string; engine?: HostConfig["engine"] }) => app.hosts.add(p),
    "host.update": (p: { id: string; name?: string; engine?: HostConfig["engine"]; logins?: boolean }) => app.hosts.update(p.id, p),
    "host.remove": (p: { id: string }) => app.hosts.remove(p.id),
    "host.probe": (p: { id: string }) => app.hosts.probe(p.id),
    "host.prune": (p: { id: string }) => app.prune(p.id),

    "project.add": (p: { source: string; name?: string; host?: string; harness?: string }) => app.addProject(p),
    "project.update": (p: { id: string; patch: Partial<ProjectConfig> }) => app.updateProject(p.id, p.patch),
    /** With `agents`, its orchestrator, agents and archived workspaces go first. `saved`: the refs in the mirror that keep their work. */
    "project.remove": (p: { id: string; agents?: boolean; force?: boolean }): Promise<{ saved: string[] }> => app.removeProject(p.id, p),
    "project.branches": async (p: { id: string }) => app.mirror(app.project(p.id)).branches(),
    "project.found": () => app.repositories(),
    "project.issues": (p: { id: string }) => app.issues(p.id),

    "workspace.create": (p: Parameters<typeof ws.createAsPerson>[0]) => ws.createAsPerson(p),
    "workspace.fromIssue": async (p: Parameters<typeof ws.createAsPerson>[0] & { number: number }) => {
      const issue = (await app.issues(p.projectId)).find((i) => i.number === p.number);
      if (!issue) throw new Error(`there is no open issue #${p.number}`);
      const { number: _n, ...rest } = p;
      return ws.createAsPerson({ ...rest, prompt: issuePrompt(issue, app.forgeName(p.projectId)), issue: { number: issue.number, title: issue.title, url: issue.url } });
    },
    "workspace.start": (p: { id: string }) => ws.start(p.id),
    "workspace.rename": (p: { id: string; name: string }) => ws.rename(p.id, p.name),
    "workspace.model": (p: { id: string; model?: string }) => ws.setModel(p.id, p.model),
    /** Every model of the services that have too many to list, for a harness in a project. Asked for when a person looks through them, and not part of the state. */
    "models.endpoints": (p: { projectId: string; harness: string; model: string }) => app.logins.endpoints({ harness: p.harness, projectId: app.project(p.projectId).id, hostId: app.hosts.known(app.project(p.projectId).defaults.host) }, p.model),
    "models.catalog": (p: { projectId: string; harness: string }): Promise<ServiceCatalog[]> => app.logins.catalog({ harness: p.harness, projectId: app.project(p.projectId).id, hostId: app.hosts.known(app.project(p.projectId).defaults.host) }),
    "workspace.usage": (p: { id: string }) => ws.usage(p.id),
    "workspace.others": (p: { id: string }) => ws.others(p.id),
    /** A person's picks, as for a new agent. */
    "workspace.restart": (p: Parameters<typeof ws.restartAsPerson>[0]) => ws.restartAsPerson(p),
    "workspace.restart.cancel": ({ id }: { id: string }) => {
      const w = ws.config(id);
      if (ws.isRestarting(id) || w.restartBefore?.began) throw new Error("The restart is under way and cannot be canceled");
      if (!w.restartPending) {
        if (app.store.tasks.all().some(t => t.workspaceId === id && t.restart?.held)) throw new Error("Only the orchestrator can take back this held restart");
        throw new Error("There is no restart lined up");
      }
      const workspace = ws.cancelRestart(id);
      if (w.restartPending.by === "orchestrator") app.orchestrators.restartCanceled(ws.config(id));
      return workspace;
    },
    "workspace.restart.dismiss": ({ id }: { id: string }) => {
      app.store.workspaces.put({ ...ws.config(id), restartError: undefined });
      app.changed();
      return ws.get(id);
    },
    "workspace.renew": (p: { id: string }) => ws.renew(p.id),
    "workspace.stop": (p: { id: string }) => ws.stop(p.id),
    "workspace.pin": (p: { id: string; pinned?: boolean }) => ws.pin(p.id, p.pinned),
    "workspace.archive": async (p: { id: string; archived?: boolean }): Promise<{ saved?: string } & Back> => {
      if (p.archived === false) return ws.unarchive(p.id);
      return ws.archive(p.id);
    },
    "workspace.remove": (p: { id: string; force?: boolean }) => ws.remove(p.id, { force: p.force, by: "person", why: "by hand" }),
    "workspace.audit": (p: { id: string }) => ws.auditNow(p.id),
    "workspace.blocked": (p: { id: string }) => ws.blocked(p.id),
    "workspace.allow": (p: { id: string; allow: EgressPolicy["allow"] }) => ws.setAllow(p.id, p.allow),
    "workspace.publish": ({ id, title, body, branch, force, pr }: { id: string; title?: string; body?: string; branch?: string; force?: boolean; pr?: boolean }) => app.publish(id, { title, body, branch, force, pr }),
    "workspace.pull": (p: { id: string; folder: string; everything?: boolean }) => app.pull(p.id, p.folder, { everything: p.everything }),
    "workspace.pr": (p: { id: string }) => app.refreshPr(p.id),

    "agent.launch": (p: { id: string; prompt?: string; resume?: boolean }) => ws.launch(p.id, p),
    "agent.say": (p: { id: string; text: string; force?: Force }) => app.queue.say(p.id, p.text, "person", yes(p.force)),
    "agent.read": (p: { id: string; lines?: number }) => ws.readAgent(p.id, p.lines ?? 80),
    "activity.list": (p: ActivityQuery) => activity.list(p),
    "search": (p: { query: string; projectId?: string; workspaceId?: string }) => app.search.find(p),

    "queue.add": (p: { workspaceId: string; text: string }) => app.queue.add(p.workspaceId, p.text),
    /** With `workspaceId`, here and below, a message of another agent's queue is refused. */
    "queue.update": (p: { id: string; text: string; workspaceId?: string }) => app.queue.update(p.id, p.text, own(p.workspaceId)),
    /** Said while a window has the edit of a message open, every now and then, and once it is closed. */
    "queue.hold": (p: { id: string; on: boolean; /** Which window, by a name it made up: another may have the same message open. */ by?: string }) => app.queue.hold(p.id, p.on, p.by),
    "queue.move": (p: { id: string; to: number; workspaceId?: string }) => app.queue.move(p.id, p.to, own(p.workspaceId)),
    "queue.delete": (p: { id: string; workspaceId?: string }) => app.queue.delete(p.id, own(p.workspaceId)),
    "queue.clear": (p: { workspaceId: string }) => app.queue.clear(p.workspaceId),
    "queue.putBack": (p: { workspaceId: string } & TakenOut) => app.queue.putBack(p.workspaceId, p),
    "queue.pause": (p: { workspaceId: string; paused: boolean }) => app.queue.pause(p.workspaceId, p.paused),
    /** `force`, here and wherever something is typed at once: true, or the id of the agent's terminal that was seen at its prompt, as the refusal named it. It holds for that terminal only. An empty name means the caller saw no terminal. */
    "queue.send": (p: { workspaceId: string; id?: string; text?: string; force?: Force }) => app.queue.send({ ...p, force: yes(p.force) }),

    "terminal.shell": (p: { id: string }) => ws.openShell(p.id),
    "terminal.close": (p: { id: string; terminal: string }) => ws.link(p.id).call("term.close", { id: p.terminal }),

    /** Everything the window shows about a workspace's branch, asked anew: what is in it, what the origin has, how its pull request is. */
    "repo.refresh": (p: { id: string }) => app.origins.look(p.id),
    "repo.status": (p: { id: string }) => ws.link(p.id).call<RepoStatus>("repo.status"),
    "repo.diff": async (p: { id: string; path?: string }) => untrusted.diff(await ws.link(p.id).call("repo.diff", { path: p.path })),
    /** A file as one agent has it against the same file as another has it. */
    "repo.against": (p: { id: string; other: string; path: string }) => against((id) => ws.link(id).call("fs.read", { path: p.path }), p.id, p.other),
    "repo.log": async (p: { id: string }) => untrusted.commits(await ws.link(p.id).call("repo.log")),
    "repo.commit": (p: { id: string; message: string }) => ws.link(p.id).call<{ head: string }>("repo.commit", { message: p.message }, 10 * 60_000),
    "repo.discard": (p: { id: string; path: string }) => ws.link(p.id).call("repo.discard", { path: p.path }),
    "repo.restore": (p: { id: string; path: string; hunk: HunkRef; undo?: boolean }) => ws.link(p.id).call("repo.restore", { path: p.path, hunk: p.hunk, undo: p.undo }),

    "tests.list": (p: { id: string }) => ws.listTests(p.id),
    "tests.run": (p: { id: string; command?: string }) => ws.runTests(p.id, p.command),
    "tests.cancel": (p: { id: string; run: string }) => ws.cancelTest(p.id, p.run),
    "tests.get": (p: { id: string; run: string }) => ws.getTest(p.id, p.run),

    "checkpoint.list": (p: { id: string }) => app.checkpoints.list(p.id),
    "checkpoint.take": (p: { id: string; label?: string }) => activity.take(p.id, p.label),
    "checkpoint.diff": (p: { id: string; n: number; to?: number }) => app.checkpoints.diff(p.id, p.n, p.to),
    "checkpoint.plan": (p: { id: string; n: number }) => app.checkpoints.plan(p.id, p.n),
    "checkpoint.restore": (p: { id: string; n: number; branch?: boolean; tell?: boolean; anyway?: boolean }) => activity.restore(p),

    "file.list": (p: { id: string; path: string }) => ws.link(p.id).call<{ name: string; dir: boolean; size: number }[]>("fs.list", { path: p.path }),
    "file.read": (p: { id: string; path: string }) => ws.link(p.id).call<{ data: string; size: number }>("fs.read", { path: p.path }),
    "file.write": (p: { id: string; path: string; data: string }) => ws.link(p.id).call<{ path: string }>("fs.write", { path: p.path, data: p.data }),

    "port.open": async (p: { id: string; port: number; localPort?: number }) => ({ localPort: await app.forwards.to(p.id, p.port, p.localPort) }),
    "port.close": (p: { id: string; port: number }) => app.forwards.close(p.id, p.port),

    /** The address to show in the window's preview. Opens the port, too, if it isn't. */
    "preview.open": (p: { id: string; port: number }) => app.previews.to(p.id, p.port),
    "preview.close": (p: { id: string; port: number }) => app.previews.close(p.id, p.port),

    "device.share": (p: { id: string; workspaceId?: string; projectId?: string; on: boolean }) => app.devices.share(p),

    "note.add": (p: Omit<ReviewNote, "id" | "at" | "sentAt">) => app.addNote(p),
    "note.delete": (p: { id: string }) => app.deleteNote(p.id),
    "note.send": (p: { id: string; extra?: string; force?: Force }) => app.sendNotes(p.id, p.extra, yes(p.force)),

    "orchestrator.begin": async (p: { projectId: string; goal?: string; crew?: Partial<Crew>; hostId?: string; fillIn?: FillIn; force?: Force }) => {
      if (p.crew) app.orchestrators.update(p.projectId, p.crew);
      return app.orchestrators.begin(p.projectId, p.goal, { hostId: p.hostId, fillIn: p.fillIn, force: yes(p.force) });
    },
    "orchestrator.update": (p: { projectId: string; crew: Partial<Crew> }) => app.orchestrators.update(p.projectId, p.crew),
    "orchestrator.pause": (p: { projectId: string; paused: boolean }) => app.orchestrators.pause(p.projectId, p.paused ? "person" : undefined),
    "orchestrator.remove": async (p: { projectId: string; agents?: boolean; force?: boolean }) => void (await app.orchestrators.remove(p.projectId, { agents: p.agents, force: p.force })),
    /** A fresh one in place of one that works on nothing. Refuses by `leadBusy` in shared/lead.ts. */
    "orchestrator.reset": (p: { projectId: string }) => app.orchestrators.reset(p.projectId),
    "orchestrator.restart": async ({ projectId, model, harness, force }: { projectId: string; model?: string; harness?: string; force?: boolean }) => {
      const lead = app.orchestrators.of(app.project(projectId).id);
      if (!lead) throw new Error("this project has no orchestrator to restart");
      return ws.restartWith(lead.id, { model, harness, force, by: "person" });
    },
    "orchestrator.issues": (p: { projectId: string; numbers: number[]; force?: Force }) => app.orchestrators.issues(p.projectId, p.numbers, yes(p.force)),
    "task.drop": (p: { id: string }) => app.orchestrators.dropAsPerson(p.id),

    "inbox.answer": (p: { id: string; answer: string }) => app.answerAsPerson(p.id, p.answer),
    "inbox.publish": (p: { id: string; approve: boolean; reason?: string }) => app.decidePublish(p.id, p.approve, p.reason),
    "inbox.skill": (p: { id: string; approve: boolean; reason?: string }) => app.publicSkills.answer(p.id, p.approve === true, p.reason),

    "secret.set": (p: { scope: string; name: string; value: string }) => { app.secrets.set(p.scope, p.name, p.value); void app.logins.keysChanged(); },
    "secret.delete": (p: { scope: string; name: string }) => { app.secrets.delete(p.scope, p.name); void app.logins.keysChanged(); },

    "sshKey.add": (p: { name: string; note?: string }) => app.sshKeys.add(p),
    /** For all agents of a project, or not any more. Like the calls for hosts, it says whom that didn't get to, and why. */
    "sshKey.share": (p: { name: string; projectId: string; on: boolean }) => app.sshKeys.share(p),
    "sshKey.delete": (p: { name: string }) => app.sshKeys.delete(p.name),
    /** A host's own keys, asked for on the network or out of `hostKeys` (lines as in known_hosts). A person compares their fingerprints before "sshKey.host.put" keeps them. */
    "sshKey.host.look": (p: { host: string; port?: number; hostKeys?: string[] }) => app.sshKeys.lookAtHost(p),
    /** In place of what was there for this host and port. `hostKeys`: "<type> <key>" for each one the person agreed to. */
    "sshKey.host.put": (p: { name: string; host: string; port?: number; user?: string; hostKeys: string[] }) => app.sshKeys.putHost(p),
    "sshKey.host.delete": (p: { name: string; host: string; port?: number }) => app.sshKeys.deleteHost(p),
    /** The last uses, newest first: of one key, or of all. */
    "sshKey.log": (p: { name?: string }) => app.sshKeys.log(p.name),

    "service.put": (p: { id?: string; name: string; speaks: Protocol; url: string; models: string[]; key?: string }) => app.logins.putService(p),
    "service.delete": (p: { id: string }) => app.logins.deleteService(p.id),

    "skill.repo.add": (p: { id: string; projects?: string[] }) => app.skillRepos.add(p.id, p.projects),
    "skill.repo.share": (p: { id: string; projects: string[] }) => app.skillRepos.share(p.id, p.projects),
    "skill.repo.update": (p: { id: string }) => app.skillRepos.update(p.id),
    "skill.repo.delete": (p: { id: string }) => app.skillRepos.remove(p.id),
    "skill.repo.get": (p: { id: string; commit: string }) => app.skillRepos.inspect(p.id, p.commit),
    "skill.repo.copy": (p: Parameters<typeof app.skillRepos.copy>[0]) => app.skillRepos.copy(p),

    /** A public skill's content as it was asked for, and what in it can run. */
    "skill.public.get": (p: { rev: string }) => app.publicSkills.look(p.rev),
    /** A person changes their mind. Without `approve` it is asked about again. */
    "skill.public.decide": (p: { projectId: string; rev: string; approve?: boolean; reason?: string }) => app.publicSkills.decide(p.projectId, p.rev, p.approve, p.reason),

    "skill.put": (p: Parameters<typeof app.skills.put>[0] & { edit?: boolean }) => app.skills.put(p, p.edit && p.name ? app.store.skills.get(p.name)?.source : undefined),
    "skill.get": (p: { id: string }) => app.skills.get(p.id),
    "skill.update": (p: { id: string; projects: "all" | string[] }) => app.skills.update(p.id, p),
    "skill.delete": (p: { id: string }) => app.skills.remove(p.id),
    "skill.give": (p: { id: string; skill: SkillPick }) => app.skills.giveAsPerson(p.id, p.skill),
    "skill.take": (p: { id: string; skill: string }) => app.skills.takeAsPerson(p.id, p.skill),

    "template.put": (p: Parameters<typeof app.snippets.putTemplate>[0]) => app.snippets.putTemplate(p),
    "template.delete": (p: { id: string }) => app.snippets.deleteTemplate(p.id),
    "command.put": (p: Parameters<typeof app.snippets.putCommand>[0]) => app.snippets.putCommand(p),
    "command.delete": (p: { id: string }) => app.snippets.deleteCommand(p.id),
    "command.run": (p: { id: string; workspaceId: string; terminal?: string; wait?: boolean }) => app.snippets.run(p),

    "login.open": (p: { provider?: string; way?: number; server?: string; projectId?: string; hostId?: string }) => app.logins.open(p),
    "login.close": (p: { room: string }) => app.logins.close(p.room),
    "login.send": (p: { room: string; text: string }) => app.logins.send(p.room, p.text),
    "login.found": (p: { room: string }) => app.logins.found(p.room),
    "login.save": (p: { room: string; name: string; files: string[]; projects: "all" | string[] }) => app.logins.save(p.room, p),
    "login.put": (p: { id?: string; name: string; files: Record<string, string>; projects: "all" | string[] }) => void app.logins.putOther(p),
    "login.token": (p: { provider: string; token: string }) => app.logins.setToken(p.provider, p.token),
    "git.look": (p: { url: string }) => look(p.url),
    "git.login": async (p: { url: string; token: string; user?: string }) => { const { id, name, account, note } = await app.logins.setGit(p); return { id, name, account, note }; },
    "login.adopt": (p: { workspaceId: string }) => app.logins.adopt(p.workspaceId),
    "login.update": (p: { id: string; use?: "login" | "key"; projects?: "all" | string[]; name?: string; without?: string[]; gitOnly?: boolean }) => app.logins.update(p.id, p),
    "login.models": (p: { id: string }) => app.logins.askModels(p.id),
    "login.renew": (p: { id: string }) => app.logins.renew(p.id),
    "login.out": (p: { id: string }) => app.logins.signOut(p.id),
    "usage.bias": ({ provider, bias }: { provider: string; bias: UsageBias | "none" }) => app.usage.setBias({ provider, bias }),
    "usage.resetBias": () => app.usage.setBias(),
    "usage.refresh": (p: { provider?: string }) => app.usage.refresh(p.provider),

    "harness.update": (p: { id?: string }) => app.updateHarness(p.id),

    "schedule.put": (p: Omit<Schedule, "id"> & { id?: string }) => app.putSchedule(p),
    "schedule.delete": (p: { id: string }) => app.schedules.delete(p.id),
    "schedule.run": (p: { id: string }) => app.schedules.run(p.id),
  };
}

/** A yes to typing at a prompt, as a client may say it: for the terminal it names, or for the one that runs now. */
const yes = (force: unknown): Force => (force === "" || (typeof force === "string" && /^agent-[\w-]{1,80}$/.test(force)) ? force : force === true);

/** The workspace a client names with a message of the queue, if it names one. */
const own = (workspaceId: unknown): string | undefined => (workspaceId === undefined ? undefined : String(workspaceId));

export type Api = ReturnType<typeof createApi>;
export type ApiMethod = keyof Api;
export type ApiParams<M extends ApiMethod> = Parameters<Api[M]> extends [infer P] ? P : Record<string, never>;
export type ApiResult<M extends ApiMethod> = Awaited<ReturnType<Api[M]>>;
