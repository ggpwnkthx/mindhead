/** When a program in a terminal is ready to be typed to. */

import { expect, test } from "bun:test";
import { Terminal } from "../../src/guest/terminals.ts";

const open = (script: string) => new Terminal(1, { id: "a", kind: "agent", title: "x", cwd: "/", argv: ["bash", "-c", script], env: { PATH: process.env.PATH! } }, { exit() {}, activity() {}, attention() {} });

test("what a shell says before the program starts isn't the program being ready, and Enter arrives as Enter", async () => {
  // As with Codex and a key: its login says something, and then it takes a while to come up.
  const t = open(`echo Successfully logged in; sleep 1.6; stty raw -echo; echo up; head -c 3 | od -An -tx1; sleep 5`);
  await t.settled(300);
  expect(await t.text(5)).toContain("up");
  await t.type("hi", true);
  for (let i = 0; i < 40 && !(await t.text(5)).includes("68 69"); i++) await Bun.sleep(50);
  // A carriage return, not the line feed that a terminal makes of it while it gathers lines.
  expect(await t.text(5)).toContain("68 69 0d");
  t.close();
});

test("a program that only ever reads lines is typed to all the same, a little later", async () => {
  const t = open("echo ready; read -r line; echo got $line; sleep 5");
  const before = Date.now();
  await t.settled(300);
  expect(Date.now() - before).toBeGreaterThan(3000);
  expect(Date.now() - before).toBeLessThan(10_000);
  await t.type("hi", true);
  for (let i = 0; i < 40 && !(await t.text(5)).includes("got"); i++) await Bun.sleep(50);
  expect(await t.text(5)).toContain("got hi");
  t.close();
}, 15_000);
