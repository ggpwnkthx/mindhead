/** The one list of what Mindhead is signed in to: once per service, for every agent on every host that can use it. */

import { Ellipsis, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { LoginInfo } from "../shared/types.ts";
import { ProjectsPick } from "./agent-settings.tsx";
import { list } from "./login-words.ts";
import { GitDialog, KeyDialog, ModelsDialog, ServiceDialog, SignInDialog, VariableDialog } from "./sign-in.tsx";
import { day, loginLook, loginTrouble } from "./status.ts";
import { ago, attempt, rpc, useApp, useClock } from "./store.ts";
import { Act, Button, Card, Confirm, Group, IconButton, type Item, List, ListRow, Menu, Notice, PageHead, Row } from "./ui.tsx";
import { askUsage, UsageMeters, useUsageWait } from "./usage.tsx";
import "./logins.css";

export { loginNote, loginsOf } from "./login-words.ts";
export { GitDialog, KeyDialog, SignInDialog } from "./sign-in.tsx";

type Adding = "service" | "git" | "models" | "variable" | LoginInfo;

/** Something is there to look at: a login, a key, or one that somebody made in a workspace. */
const isSet = (l: LoginInfo) => l.signedIn || !!l.key || l.own.length > 0;

export function Logins() {
  const app = useApp();
  useClock();
  const [adding, setAdding] = useState<Adding>();
  const [deleting, setDeleting] = useState<{ scope: string; name: string }>();
  const set = app.logins.filter(isSet);
  const not = app.logins.filter((l) => !isSet(l));
  // What is wrong comes first.
  const of = (group: LoginInfo["group"]) => set.filter((l) => l.group === group).toSorted((a, b) => Number(!!loginTrouble(b)) - Number(!!loginTrouble(a)));
  // A service's key for every project is shown with the service.
  const variables = app.secrets.filter((s) => !(s.scope === "all" && app.logins.some((l) => l.key === s.name)));
  const readers = (name: string) => app.harnesses.filter((h) => h.secrets.includes(name)).map((h) => h.name).join(", ");
  const about = (s: (typeof variables)[number]) => {
    if (s.scope === "all") return readers(s.name) ? `For ${readers(s.name)}, in every project` : "No harness reads this one";
    const before = app.logins.find((l) => l.keyName === s.name && isSet(l));
    return `Every agent in ${app.projects.find((p) => p.id === s.scope)?.name ?? "a removed project"}${before ? `, where it goes before ${before.name}'s login` : ""}`;
  };
  const add: Item[] = [
    { title: "Models" },
    ...not.filter((l) => l.group === "models").map((l): Item => ({ label: l.name, note: `${l.ways.length ? "For" : "With an API key, for"} ${list(l.harnesses.map((h) => h.name))}`, run: () => setAdding(l) })),
    { label: "Another provider", note: "Any that speaks OpenAI's or Anthropic's protocol, your own server included", always: true, run: () => setAdding("models") },
    { title: "Git" },
    ...not.filter((l) => l.group === "git").map((l): Item => ({ label: l.name, note: "Clone, push and pull requests", run: () => setAdding(l) })),
    { label: "Another git host", note: "GitLab, Codeberg, Bitbucket, or a server of your own", always: true, run: () => setAdding("git") },
    { title: "Anything else" },
    { label: "Another service", note: "A package or container registry, a cloud: what a tool signs in to with a file", always: true, run: () => setAdding("service") },
    { label: "A key or variable", note: "For one project, or for whatever else the work needs", always: true, run: () => setAdding("variable") },
  ];
  const cards = (title: string, logins: LoginInfo[], spot?: string) => (logins.length > 0 || spot) && <section className="logins" id={spot && `set-${spot}`}><h2>{title}</h2>{logins.length ? logins.map((l) => <LoginCard key={l.id} login={l} />) : <p className="muted">Use Add to connect a Git host.</p>}</section>;
  const usual = not.filter((l) => l.ways.length);
  return (
    <>
      <PageHead title="Logins and keys" actions={<Menu align="end" search="Find a service" items={add} trigger={(p) => <Button icon={Plus} {...p}>Add</Button>} />}>Sign in to each service once. Mindhead keeps the login on its own machine, renews it there, and hands it to every agent that can use it.</PageHead>
      {cards("Models", of("models"))}
      {cards("Git", of("git"), "git")}
      {cards("Other services", of("other"))}
      {usual.length > 0 && <Group title="Not signed in"><List>{usual.map((l) => <ListRow key={l.id} look={loginLook(l)} title={l.name} note={l.group === "git" ? "To clone, push and open pull requests" : `For ${list(l.harnesses.map((h) => h.name))}`} side={<Button onClick={() => setAdding(l)}>Sign in</Button>} />)}</List></Group>}
      <section className="set" id="set-variables">
        <h2>Keys and variables</h2>
        {!variables.length && <Row label="None yet" note="A key for one project only, or whatever else its agents' work needs, as an environment variable"><Button onClick={() => setAdding("variable")}>Add one</Button></Row>}
        {variables.map((s) => <Row key={s.scope + s.name} label={s.name} note={about(s)}><IconButton icon={Trash2} label={`Delete ${s.name}`} onClick={() => setDeleting(s)} /></Row>)}
      </section>
      {adding === "service" ? <ServiceDialog onClose={() => setAdding(undefined)} /> : adding === "git" ? <GitDialog onClose={() => setAdding(undefined)} /> : adding === "models" ? <ModelsDialog onClose={() => setAdding(undefined)} /> : adding === "variable" ? <VariableDialog onClose={() => setAdding(undefined)} />
        : adding && <SignInTo l={adding} onClose={() => setAdding(undefined)} />}
      {deleting && <Confirm title={`Delete ${deleting.name}?`} action="Delete" danger onClose={() => setDeleting(undefined)} run={async () => (await attempt(() => rpc("secret.delete", deleting), "Deleted")).ok}><p>Agents started from now on don't get it.</p></Confirm>}
    </>
  );
}

/** A git host without ways of its own takes a token, which first needs to know what the host is. */
function SignInTo({ l, onClose }: { l: LoginInfo; onClose(): void }) {
  return l.git && !l.ways.length ? <GitDialog address={l.git.url} onClose={onClose} /> : <SignInDialog provider={l.id} onClose={onClose} />;
}

/** Every login looks the same: its state and whose it is, what is wrong and the way to fix it, who gets it, how much is used. */
function LoginCard({ login: l }: { login: LoginInfo }) {
  const app = useApp();
  const [dialog, setDialog] = useState<"sign in" | "key" | "out">();
  const trouble = loginTrouble(l);
  const wait = useUsageWait(l.id);
  const who = [l.signedIn && (l.account ?? l.accountName ?? (l.group === "other" ? "" : "Signed in")), l.signedIn && (l.renews ? "renewed by Mindhead" : l.expiresAt ? `until ${day(l.expiresAt)}` : ""), l.key && !l.git && "API key"].filter(Boolean).join(", ");
  const update = (patch: Omit<Parameters<typeof rpc<"login.update">>[1] & {}, "id">, done?: string) => void attempt(() => rpc("login.update", { id: l.id, ...patch }), done);
  return (
    <Card look={loginLook(l)} title={l.name} note={who} className="login" actions={<Menu align="end" items={itemsOf(l, setDialog, wait)} trigger={(p) => <IconButton icon={Ellipsis} label={`More for ${l.name}`} {...p} />} />}>
      {trouble && <Notice><p>{trouble}</p>{l.group !== "other" && <Button kind="primary" onClick={() => setDialog("sign in")}>Sign in again</Button>}</Notice>}
      {app.workspaces.filter((w) => l.own.includes(w.id)).map((w) => <Notice key={w.id}><p>Somebody signed in inside <a href={`#/w/${w.id}`}>{w.name}</a>. Only that one has it.</p><Act run={() => attempt(() => rpc("login.adopt", { workspaceId: w.id }), "Every agent that can use it has it now")}>Use it for all</Act></Notice>)}
      {usesOf(l).map((line, i) => <p key={i}>{line}</p>)}
      {l.git && l.signedIn && <Row label="Agents may use git with it themselves" note="They can then push to, and read, every repository that you can. The others publish through Mindhead, which asks you"><ProjectsPick label="Whose agents may use git with it" none={{ label: "Only Mindhead" }} value={l.projects ?? []} onChange={(projects) => update({ projects })} /></Row>}
      {l.group === "other" && <Row label="For"><ProjectsPick label="Whose agents get it" value={l.projects ?? []} onChange={(projects) => update({ projects })} /></Row>}
      <UsageMeters id={l.id} />
      {dialog === "sign in" && <SignInTo l={l} onClose={() => setDialog(undefined)} />}
      {dialog === "key" && (l.mine ? <ModelsDialog login={l} onClose={() => setDialog(undefined)} /> : <KeyDialog provider={l.id} onClose={() => setDialog(undefined)} />)}
      {dialog === "out" && <SignOut l={l} onClose={() => setDialog(undefined)} />}
    </Card>
  );
}

/** What it is for, a sentence each. */
function usesOf(l: LoginInfo): ReactNode[] {
  const gets = (what: "login" | "key") => list(l.harnesses.filter((h) => h.gets === what).map((h) => h.name));
  if (l.group === "other") return [<code>{l.files?.map((f) => `~/${f}`).join(", ")}</code>];
  if (l.git) return [
    l.signedIn ? (l.git.kind === "other" ? "Mindhead clones and pushes with it." : `Mindhead clones, pushes and opens ${l.git.kind === "gitlab" ? "merge" : "pull"} requests with it.`) : "Not signed in. Mindhead uses what git and gh on its machine are signed in with, if anything.",
    gets("login") && `${gets("login")} agents get it for Copilot's models, and can do with it whatever you can.`,
    l.gitOnly && "It is for git only: no agent gets it for models.",
    !l.gitOnly && l.models === false && `GitHub says that this account has no Copilot, so ${gets("login") ? "no other agents" : "agents don't"} get it for models.`,
    gets("key") && `${gets("key")} has a token of its own.`,
    l.note,
  ].filter(Boolean);
  return [
    l.mine && `${l.mine.url}, ${l.mine.models.length > 2 ? `${l.mine.models.length} models` : list(l.mine.models)}.`,
    gets("login") && gets("key") ? `The account is for ${gets("login")}, the API key for ${gets("key")}.` : gets("login") || gets("key") ? `For ${gets("login") || gets("key")}.` : (l.signedIn || l.key) && "No harness gets it.",
    l.signedIn && !l.key && l.only,
  ].filter(Boolean);
}

/** Whether a harness gets the account, and why it doesn't although it may. */
function allow(l: LoginInfo, h: LoginInfo["harnesses"][number], why?: string): Item {
  return { label: h.name, checked: !h.off, note: h.off || h.gets ? undefined : why, run: () => void attempt(() => rpc("login.update", { id: l.id, without: l.harnesses.filter((x) => (x.id === h.id ? !x.off : x.off)).map((x) => x.id) })) };
}

/** The rest of what can be done with a login, in the same order for each. */
function itemsOf(l: LoginInfo, ask: (dialog: "sign in" | "key" | "out") => void, wait?: string): Item[] {
  const lookNow: Item = {
    label: "Look now",
    note: wait ?? (l.git ? "Ask GitHub how much of Copilot is used" : "Ask the service how much is used"),
    disabled: !!wait,
    run: () => void askUsage(l.id),
  };
  const takers = l.harnesses.filter((h) => h.account);
  const use = (use: "login" | "key") => void attempt(() => rpc("login.update", { id: l.id, use }), "Agents started from now on use it");
  const setGitOnly = (on: boolean) => void attempt(() => rpc("login.update", { id: l.id, gitOnly: on }), on ? "It is for git only now" : "Agents have it for models again");
  const signIn: Item[] = l.group !== "other" && (l.signedIn || l.ways.length) ? [{ label: l.signedIn ? "Sign in again" : "Sign in", run: () => ask("sign in") }] : [];
  const out: Item[] = l.signedIn ? ["line", { label: "Sign out", note: "On every host at once", danger: true, run: () => ask("out") }] : [];
  if (l.group === "other") return out.slice(1);
  if (l.git) return [
    ...signIn,
    ...(l.keyName ? [{ label: l.key ? "Change the token for Copilot CLI" : "A separate token for Copilot CLI", note: l.key ? undefined : "One that can't touch your repositories", run: () => ask("key") }] : []),
    ...(l.signedIn && (!l.gitOnly || l.key) ? [lookNow] : []),
    ...(l.key ? [{ label: "Delete the token for Copilot CLI", danger: true, run: () => void attempt(() => rpc("secret.delete", { scope: "all", name: l.key! }), "Deleted") }] : []),
    ...(l.signedIn && takers.length ? ["line" as const, { title: "This login is for Copilot's models in" },
      { label: "None, for git only", note: l.gitOnly ? "Mindhead alone has it" : "No agent gets it for models", checked: !!l.gitOnly, run: () => setGitOnly(!l.gitOnly) },
      // With it off, the ticks are kept but say nothing.
      ...(l.gitOnly ? [] : takers.map((h) => allow(l, h, l.models === false ? "This account has no Copilot" : "Needs a sign-in with a code, not a token"))),
      ...(!l.gitOnly && l.models === false ? [{ label: "Ask GitHub about Copilot again", run: () => void attempt(() => rpc("login.models", { id: l.id }), (has) => (has ? "It has Copilot now" : "Still no Copilot, says GitHub")) }] : [])] : []),
    ...out,
  ];
  return [
    ...(l.signedIn && l.key && takers.length ? [{ title: `${list(takers.map((h) => h.name))} ${takers.length > 1 ? "work" : "works"} with` }, { label: "The account", checked: l.use === "login", run: () => use("login") }, { label: "The API key", checked: l.use === "key", run: () => use("key") }, "line" as const] : []),
    ...signIn,
    ...(l.renews ? [{ label: "Renew it now", note: l.renewedAt ? `Last time ${ago(l.renewedAt) === "now" ? "just now" : `${ago(l.renewedAt)} ago`}` : undefined, run: () => void attempt(() => rpc("login.renew", { id: l.id }), (ok) => (ok ? "Renewed, and every agent has the new one" : "It couldn't be renewed")) }] : []),
    ...(l.mine || l.keyName ? [{ label: l.mine ? "Change it" : l.key ? "Change the API key" : "Add an API key", run: () => ask("key") }] : []),
    ...(l.signedIn || l.key ? [lookNow] : []),
    ...(l.mine ? [{ label: "Remove it", danger: true, run: () => void attempt(() => rpc("service.delete", { id: l.id }), "Removed") }] : []),
    ...(l.key && !l.mine ? [{ label: "Delete the API key", danger: true, run: () => void attempt(() => rpc("secret.delete", { scope: "all", name: l.key! }), "Deleted") }] : []),
    ...(l.signedIn && takers.length > 1 ? ["line" as const, { title: "The account is for" }, ...takers.map((h) => allow(l, h))] : []),
    ...out,
  ];
}

function SignOut({ l, onClose }: { l: LoginInfo; onClose(): void }) {
  return (
    <Confirm title={`Sign out of ${l.name}?`} action="Sign out" danger onClose={onClose} run={async () => (await attempt(() => rpc("login.out", { id: l.id }), "Signed out everywhere")).ok}>
      <p>Mindhead deletes the login here and in every running workspace. {l.group === "models" ? "Agents that are at work can't go on without it. " : l.group === "git" ? "Projects there go back to git's own login on this machine. " : ""}Hosts that can't be reached now lose it when they are back.</p>
    </Confirm>
  );
}
