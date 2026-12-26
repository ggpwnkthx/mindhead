/** When a program in a terminal is ready to be typed to. */

import { expect, test } from "bun:test";
import { Terminal } from "../../src/guest/terminals.ts";

const open = (script: string) => new Terminal(1, { id: "a", kind: "agent", title: "x", cwd: "/", argv: ["bash", "-c", script], env: { PATH: process.env.PATH! } }, { exit() {}, activity() {}, attention() {} });
const shows = async (t: Terminal, text: string) => {
  for (const end = Date.now() + 4000; !(await t.text(5)).includes(text); await Bun.sleep(5)) if (Date.now() > end) throw new Error(`it shows: ${await t.text(5)}`);
};

test("what a shell says before the program starts isn't the program being ready, and Enter arrives as Enter", async () => {
  // As with Codex and a key: its login says something, and then it takes a while to come up. Here it comes up when it is told to.
  const t = open("echo Successfully logged in; read -r go; stty raw -echo; head -c 3 | od -An -tx1; cat");
  let ready = false;
  const settled = t.settled(50).then(() => { ready = true; });
  await shows(t, "logged in");
  // Quiet for several times as long as is asked for.
  await Bun.sleep(250);
  expect(ready).toBe(false);
  t.write("\n");
  await settled;
  await t.type("hi", true);
  // A carriage return, not the line feed that a terminal makes of it while it gathers lines.
  await shows(t, "68 69 0d");
  t.close();
});

test("a program that only ever reads lines is typed to all the same, a little later", async () => {
  const t = open("echo ready; read -r line; echo got $line; cat");
  const before = Date.now();
  await t.settled(50, undefined, 300);
  expect(Date.now() - before).toBeGreaterThanOrEqual(300);
  await t.type("hi", true);
  await shows(t, "got hi");
  t.close();
});
