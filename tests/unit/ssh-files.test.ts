/** Mindhead's part of an agent's ~/.ssh: the agent's own stays, and each name ssh is given leads where it says. */

import { afterEach, expect, spyOn, test } from "bun:test";
import { createPrivateKey, sign } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo, type Server } from "node:net";
import { userInfo } from "node:os";
import { join } from "node:path";
import { SshKeyFile, SshKeys } from "../../src/core/ssh-keys.ts";
import { SshAgent } from "../../src/guest/ssh-agent.ts";
import { arrange } from "../../src/guest/ssh-files.ts";
import { type GivenSshKey, type SshKeyHost, sshNameFor, sshNames } from "../../src/shared/ssh-keys.ts";
import { signatureBlob } from "../../src/shared/ssh-wire.ts";
import { tempDir } from "../home.ts";

const HOST_KEY = { type: "ssh-ed25519", key: "AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl", fingerprint: "" };
const OPTS = { socket: "/run/x.sock", proxied: false };

const cleanup: (() => unknown)[] = [];
// Removing a container takes a while on a busy machine.
afterEach(async () => { for (const c of cleanup.splice(0).reverse()) await c(); }, 60_000);

function home() {
  const at = tempDir("mindhead-ssh-files-");
  cleanup.push(() => rmSync(at, { recursive: true, force: true }));
  const dir = join(at, ".ssh");
  return { at, dir, read: (file: string) => readFileSync(join(dir, file), "utf8"), own: (files: Record<string, string>) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text); } };
}

const host = (port: number, user?: string, name = "git.example"): SshKeyHost => ({ host: name, port, ...(user ? { user } : {}), hostKeys: [HOST_KEY] });
const key = (name: string, ...hosts: SshKeyHost[]): GivenSshKey => ({ name, publicKey: `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${name} mindhead:${name}`, hosts });

async function run(argv: string[], env: Record<string, string> = {}): Promise<{ code: number; out: string; err: string }> {
  const proc = Bun.spawn(argv, { env: { ...process.env, ...env }, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { code: await proc.exited, out, err };
}

/** What `ssh -G` makes of a name. */
async function asked(dir: string, name: string) {
  const { out, err } = await run(["ssh", "-T", "-G", "-F", join(dir, "config"), name]);
  expect(err).toBe("");
  const all = (k: string) => out.split("\n").filter((l) => l.startsWith(`${k} `)).map((l) => l.slice(k.length + 1));
  const one = (k: string) => all(k)[0];
  const [hostname, port] = [one("hostname")!, Number(one("port"))];
  // Without an alias, this is what it looks up in known_hosts; the test with a real server shows that.
  expect(one("hostkeyalias")).toBeUndefined();
  return { hostname, port, user: one("user"), identities: all("identityfile").map((f) => f.slice(join(dir, "mindhead/").length)), known: port === 22 ? hostname : `[${hostname}]:${port}` };
}

test("public halves are in a directory of Mindhead's, and the agent's files are left alone", () => {
  const { at, dir, read, own } = home();
  const mine = { "a.pub": "ssh-ed25519 AAAA me@here\n", "mindhead-a.pub": "ssh-ed25519 BBBB me@there\n", "b.pub": "ssh-ed25519 CCCC mindhead:b\n", "id_ed25519.pub": "ssh-ed25519 DDDD mindhead:other\n" };
  own(mine);
  const unchanged = () => { for (const [f, text] of Object.entries(mine)) expect(read(f), f).toBe(text); };
  arrange(at, [key("a", host(22))], OPTS);
  unchanged();
  expect(read("mindhead/a.pub")).toBe(`${key("a").publicKey}\n`);
  expect(read("config")).toContain(`IdentityFile ${join(dir, "mindhead/a.pub")}\n`);
  arrange(at, [key("c")], OPTS);
  expect(readdirSync(join(dir, "mindhead"))).toEqual(["c.pub"]);
  arrange(at, [], OPTS);
  unchanged();
  expect(readdirSync(join(dir, "mindhead"))).toEqual([]);
  expect(readdirSync(dir).sort()).toEqual([...Object.keys(mine), "mindhead"].sort());
});

test("a link in the place of Mindhead's directory is not followed", () => {
  const { at, dir, read, own } = home();
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  cleanup.push(() => warn.mockRestore());
  own({});
  const theirs = join(at, "theirs");
  mkdirSync(theirs);
  writeFileSync(join(theirs, "a.pub"), "mine");
  writeFileSync(join(theirs, "z.pub"), "mine");
  symlinkSync(theirs, join(dir, "mindhead"));
  arrange(at, [key("a", host(22))], OPTS);
  expect(readdirSync(theirs).sort()).toEqual(["a.pub", "z.pub"]);
  expect(readFileSync(join(theirs, "a.pub"), "utf8")).toBe("mine");
  // ssh still gets at the keys, by the socket.
  expect(read("config")).toContain("IdentityAgent /run/x.sock");
  expect(read("config")).not.toContain("Identit" + "iesOnly");
  expect(warn).toHaveBeenCalled();
});

test("what the earlier scheme wrote is removed only when it is surely Mindhead's", () => {
  const { at, dir, own } = home();
  const line = (name: string) => `${key(name).publicKey}\n`;
  const before = {
    // Of a key that is given now.
    "a.pub": line("a"), "mindhead-a.pub": line("a"),
    // Of keys taken back since: named by the old part of the config.
    "gone.pub": line("gone"), "mindhead-old.pub": line("old"),
    // The agent's: not named there, under another name, or not the line that Mindhead writes.
    "kept.pub": line("kept"), "copy-of-a.pub": line("a"), "edited.pub": `${line("edited")}# mine\n`,
  };
  const part = ["gone", "mindhead-old", "edited"].map((f) => `  IdentityFile ${join(dir, `${f}.pub`)}`);
  own({ ...before, config: `# >>> mindhead: the SSH keys you were given. Mindhead writes this part anew\nHost git.example\n${part.join("\n")}\n# <<< mindhead\nHost mine\n  IdentityFile ${join(dir, "kept.pub")}\n` });
  arrange(at, [key("a", host(22))], OPTS);
  expect(readdirSync(dir).filter((f) => f.endsWith(".pub")).sort()).toEqual(["copy-of-a.pub", "edited.pub", "kept.pub"]);
  // Once that is done, a copy that the agent makes is its own.
  writeFileSync(join(dir, "a.pub"), line("a"));
  arrange(at, [key("a", host(22))], OPTS);
  expect(existsSync(join(dir, "a.pub"))).toBe(true);
});

test("the agent's own lines in config and known_hosts stay, byte for byte", () => {
  const { at, dir, own } = home();
  // Not UTF-8, without a newline at the end.
  const mine = { config: Buffer.from("# caf\xe9\nHost other\n  User me", "latin1"), known_hosts: Buffer.from("other.test ssh-ed25519 AAAA \xfc", "latin1") };
  own({});
  for (const [f, text] of Object.entries(mine)) writeFileSync(join(dir, f), text);
  arrange(at, [key("a", host(2222))], OPTS);
  for (const [f, text] of Object.entries(mine)) expect(readFileSync(join(dir, f)).subarray(-text.length)).toEqual(text);
  arrange(at, [], OPTS);
  for (const [f, text] of Object.entries(mine)) expect(readFileSync(join(dir, f))).toEqual(text);
});

test("a file that can't be read is not an empty one", () => {
  for (const spoil of ["mode", "directory", "loop", "nowhere"] as const) {
    const { at, dir, read, own } = home();
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    cleanup.push(() => warn.mockRestore());
    own({});
    const config = join(dir, "config");
    if (spoil === "mode") { writeFileSync(config, "Host mine\n"); chmodSync(config, 0); }
    if (spoil === "directory") { mkdirSync(config); writeFileSync(join(config, "x"), "x"); }
    if (spoil === "loop") symlinkSync("config", config);
    if (spoil === "nowhere") symlinkSync(join(at, "no/such/file"), config);
    for (const keys of [[key("a", host(22))], []]) arrange(at, keys, OPTS);
    arrange(at, [key("a", host(22))], OPTS);
    // Root reads all the same.
    if (spoil === "mode" && process.getuid?.() !== 0) { chmodSync(config, 0o600); expect(read("config")).toBe("Host mine\n"); expect(warn).toHaveBeenCalled(); }
    if (spoil === "directory") expect(read("config/x")).toBe("x");
    if (spoil === "loop" || spoil === "nowhere") expect(lstatSync(config).isSymbolicLink()).toBe(true);
    // The rest is arranged all the same.
    expect(read("known_hosts")).toContain("git.example ssh-ed25519");
    expect(read("mindhead/a.pub")).toContain("mindhead:a");
  }
});

test("a linked config stays a link", () => {
  const { at, dir, own } = home();
  own({});
  writeFileSync(join(at, "dotfiles"), "");
  symlinkSync(join(at, "dotfiles"), join(dir, "config"));
  arrange(at, [key("a", host(22))], OPTS);
  expect(readFileSync(join(at, "dotfiles"), "utf8")).toContain("Host git.example");
  arrange(at, [], OPTS);
  expect(lstatSync(join(dir, "config")).isSymbolicLink()).toBe(true);
  expect(readFileSync(join(at, "dotfiles"), "utf8")).toBe("");
});

test("two places at one host: each name leads to one of them, with its own user, port and keys", async () => {
  const { at, dir, read, own } = home();
  own({ config: "Host *\n  Compression yes\n" });
  const keys = [key("a", host(22)), key("b", host(2222, "bob"))];
  arrange(at, keys, OPTS);
  const me = userInfo().username;
  const first = { hostname: "git.example", port: 22, user: me, identities: ["a.pub"], known: "git.example" };
  const second = { hostname: "git.example", port: 2222, user: "bob", identities: ["b.pub"], known: "[git.example]:2222" };
  for (const [name, expected] of [["git.example", first], ["git.example-a", first], ["git.example+a+22", first], ["git.example-b", second], ["git.example+b+2222", second]] as const) {
    expect(await asked(dir, name), name).toEqual(expected);
    expect((await run(["ssh-keygen", "-F", expected.known, "-f", join(dir, "known_hosts")])).code, name).toBe(0);
  }
  expect(read("known_hosts")).toContain("[git.example]:2222 ssh-ed25519");
});

test("the plain name is the place on port 22, else the first named; a place is host, port and user", async () => {
  const { at, dir, own } = home();
  own({});
  arrange(at, [key("a", host(2222, "x")), key("b", host(22, "git")), key("c", host(22)), key("d", host(22, "git"))], OPTS);
  expect(await asked(dir, "git.example")).toMatchObject({ port: 22, user: "git", identities: ["b.pub", "d.pub"] });
  arrange(at, [key("a", host(2222, "x")), key("b", host(2200))], OPTS);
  expect(await asked(dir, "git.example")).toMatchObject({ port: 2222, user: "x", identities: ["a.pub"] });
});

test("a name of its own stays as it is while other keys and hosts come and go", async () => {
  const { at, dir, own } = home();
  own({});
  const a = key("a", host(2222, "git"));
  const names = ["git.example-a", "git.example+a+2222"];
  const what = () => Promise.all(names.map((n) => asked(dir, n)));
  arrange(at, [a], OPTS);
  const alone = await what();
  expect(alone[0]).toMatchObject({ port: 2222, user: "git", identities: ["a.pub"] });
  for (const more of [[key("0", host(22))], [key("b", host(2222, "git"))], [key("b", host(22, undefined, "else.test"))], []]) {
    arrange(at, [...more, a], OPTS);
    expect(await what()).toEqual(alone);
  }
});

test("a key for several ports of a host, and names that would mean two things", async () => {
  const several = [key("a", host(2222), host(22), host(2200))];
  expect(sshNames(several).map((n) => n.names)).toEqual([["git.example"], ["git.example+a+2222"], ["git.example-a", "git.example+a+22"], ["git.example+a+2200"]]);
  expect(several[0]!.hosts.map((h) => sshNameFor(sshNames(several), "a", h))).toEqual(["git.example+a+2222", undefined, "git.example+a+2200"]);

  const unclear = [key("c", host(22, "u", "a-b")), key("b-c", host(22, "v", "a")), key("x", host(22, "w", "a-b-c"))];
  const all = sshNames(unclear).flatMap((n) => n.names);
  expect(new Set(all).size).toBe(all.length);
  expect(all).not.toContain("a-b-b-c");
  // "a-b-c" is a host of its own, so neither of the two keys can be called that.
  const { at, dir, own } = home();
  own({});
  arrange(at, unclear, OPTS);
  expect(await asked(dir, "a-b-c")).toMatchObject({ user: "w", identities: ["x.pub"] });
  expect(await asked(dir, "a-b+c+22")).toMatchObject({ user: "u", identities: ["c.pub"] });
  expect(await asked(dir, "a+b-c+22")).toMatchObject({ user: "v", identities: ["b-c.pub"] });
});

test("which name to use is said where the host's name won't do", () => {
  const one = [key("a", host(22))];
  expect(sshNameFor(sshNames(one), "a", host(22))).toBeUndefined();
  // Two keys for one repository host: by its name alone it takes the first it knows.
  const two = [key("a", host(22, "git")), key("b", host(22, "git"))];
  expect(["a", "b"].map((k) => sshNameFor(sshNames(two), k, host(22)))).toEqual(["git.example-a", "git.example-b"]);
});

test("an agent hears the name to use", () => {
  const keys = new SshKeys({} as any);
  Object.assign(keys as any, { held: () => [key("a", host(22)), key("b", host(2222, "bob"))] });
  expect(keys.of({ projectId: "p", hostId: "local" })).toEqual([
    { name: "a", hosts: ["git.example:22"] },
    { name: "b", hosts: ["bob@git.example:2222"], as: { "bob@git.example:2222": "git.example-b" } },
  ]);
});

/** A real server, as in ssh-keys.test.ts: "docker", the program MINDHEAD_TEST_SSHD names, or this machine's. */
const SSHD = process.env.MINDHEAD_TEST_SSHD || ["/usr/sbin/sshd", "/usr/bin/sshd"].find(existsSync);

const listening = (s: Server) => new Promise<number>((r) => { if (s.listening) r((s.address() as AddressInfo).port); else s.once("listening", () => r((s.address() as AddressInfo).port)); });

async function sshd(dir: string, keys: string[]): Promise<{ port: number; user: string; hostKey: string }> {
  const lines = keys.map((k) => `restrict,command="echo ok" ${k}`).join("\n");
  await run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "", "-f", join(dir, "host")]);
  const hostKey = readFileSync(join(dir, "host.pub"), "utf8").trim().split(" ")[1]!;
  if (SSHD === "docker") {
    const script = `apk add -q openssh-server && echo "$HOSTKEY" | base64 -d > /etc/ssh/k && chmod 600 /etc/ssh/k && adduser -D deploy && sed -i "s/^deploy:!/deploy:*/" /etc/shadow && echo "$LINES" > /etc/ssh/keys && exec /usr/sbin/sshd -D -e -h /etc/ssh/k -o AuthorizedKeysFile=/etc/ssh/keys -o PasswordAuthentication=no`;
    const { out, code, err } = await run(["docker", "run", "-d", "--rm", "-p", "127.0.0.1::22", "-e", `LINES=${lines}`, "-e", `HOSTKEY=${readFileSync(join(dir, "host")).toString("base64")}`, "docker.io/library/alpine:3.22", "sh", "-c", script]);
    if (code) throw new Error(err);
    const id = out.trim();
    cleanup.push(() => run(["docker", "rm", "-f", "-t", "0", id]));
    const port = Number((await run(["docker", "port", id, "22"])).out.trim().split(":").at(-1));
    for (const end = Date.now() + 40_000; !(await run(["ssh-keyscan", "-p", String(port), "127.0.0.1"])).out; await Bun.sleep(200)) if (Date.now() > end) throw new Error("no sshd");
    return { port, user: "deploy", hostKey };
  }
  writeFileSync(join(dir, "keys"), `${lines}\n`, { mode: 0o600 });
  const free = createServer().listen(0, "127.0.0.1");
  const port = await listening(free);
  await new Promise((done) => free.close(done));
  const proc = Bun.spawn([SSHD!, "-D", "-e", "-f", "/dev/null", "-p", String(port), "-h", join(dir, "host"), "-o", "ListenAddress=127.0.0.1", "-o", `AuthorizedKeysFile=${join(dir, "keys")}`, "-o", "StrictModes=no", "-o", "PidFile=none", "-o", "PasswordAuthentication=no"], { stdout: "ignore", stderr: "ignore" });
  cleanup.push(() => proc.kill());
  for (const end = Date.now() + 10_000; !(await run(["ssh-keyscan", "-p", String(port), "127.0.0.1"])).out; await Bun.sleep(100)) if (Date.now() > end) throw new Error("no sshd");
  return { port, user: userInfo().username, hostKey };
}

test.skipIf(!SSHD)("a real ssh finds the host's key under every name, and offers that place's key", async () => {
  const { at, dir } = home();
  const file = new SshKeyFile(join(at, "keys.json"));
  const stored = ["a", "b"].map((name) => file.make(name));
  const given = stored.map((k) => key(k.name)).map((k, i) => ({ ...k, publicKey: `ssh-ed25519 ${stored[i]!.public} mindhead:${k.name}` }));
  const server = await sshd(at, given.map((k) => k.publicKey));
  const hostKeys = [{ type: "ssh-ed25519", key: server.hostKey, fingerprint: "" }];
  given[0]!.hosts = [{ host: "git.example", port: 22, hostKeys }];
  given[1]!.hosts = [{ host: "git.example", port: 2222, hostKeys }];

  const signed: string[] = [];
  const agent = new SshAgent(at, { socket: join(at, "agent.sock") });
  const listener = agent.listen();
  cleanup.push(() => listener.close());
  agent.put("me", given, async (p) => {
    const k = stored.find((x) => x.public === p.key)!;
    signed.push(k.name);
    const secret = createPrivateKey({ key: Buffer.from(k.private, "base64"), format: "der", type: "pkcs8" });
    return { signature: signatureBlob(sign(null, Buffer.from(p.data, "base64"), secret)).toString("base64") };
  });

  const ssh = (name: string, known = join(dir, "known_hosts")) => run(["ssh", "-F", join(dir, "config"), "-o", `UserKnownHostsFile=${known}`, "-o", "GlobalKnownHostsFile=/dev/null", "-o", "BatchMode=yes",
    // To this server, whatever the name says; ssh still checks the name's own host and port.
    "-o", `ProxyCommand=${process.execPath} ${join(import.meta.dir, "../../src/guest/main.ts")} ssh-proxy 127.0.0.1 ${server.port}`, "-l", server.user, name, "hello"], { HTTPS_PROXY: "", https_proxy: "", SSH_AUTH_SOCK: "" });
  for (const [name, which, known] of [["git.example", "a", "git.example"], ["git.example-a", "a", "git.example"], ["git.example+a+22", "a", "git.example"], ["git.example-b", "b", "[git.example]:2222"], ["git.example+b+2222", "b", "[git.example]:2222"]] as const) {
    signed.length = 0;
    expect(await ssh(name), name).toMatchObject({ code: 0, out: "ok\n" });
    expect(signed, name).toEqual([which]);
    expect((await ssh(name, "/dev/null")).err, name).toContain(`No ED25519 host key is known for ${known} and you have requested strict checking`);
  }
}, 120_000);
