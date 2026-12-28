/**
 * The ssh-agent of a workspace, without a key in it.
 *
 * It lists the public halves of the keys that the workspace was given, and
 * has the controller sign with them (core/ssh-keys.ts), which looks at each
 * request whether the workspace still has that key. Nothing can be added,
 * removed or locked. The protocol is draft-miller-ssh-agent.
 *
 * Another Mindhead may be looking after this workspace, too. Each has its own
 * keys, and signs with those.
 */

import { rmSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import type { GivenSshKey } from "../shared/ssh-keys.ts";
import { SshReader, sshString, u32 } from "../shared/ssh-wire.ts";
import { arrange } from "./ssh-files.ts";

export const SSH_SOCKET = "/run/mindhead/ssh-agent.sock";

const FAILURE = 5, REQUEST_IDENTITIES = 11, IDENTITIES_ANSWER = 12, SIGN_REQUEST = 13, SIGN_RESPONSE = 14;
const MAX_MESSAGE = 256 * 1024;

/** Has a Mindhead sign with one of its keys: both in base64, and so is the signature. */
export type Signer = (p: { key: string; data: string }) => Promise<{ signature: string }>;

/** The key itself, out of its line for authorized_keys. */
const blobOf = (k: GivenSshKey) => k.publicKey.split(" ")[1]!;

export class SshAgent {
  private readonly given = new Map<string, { keys: GivenSshKey[]; sign: Signer }>();

  constructor(private readonly home: string, private readonly opts: { socket?: string; proxied?: boolean } = {}) {}

  get socket(): string {
    return this.opts.socket ?? SSH_SOCKET;
  }

  listen(): Server {
    rmSync(this.socket, { force: true });
    return createServer((client) => this.serve(client)).on("error", (err) => console.warn(`no ssh-agent: ${err.message}`)).listen(this.socket);
  }

  /** From now on these, and no others from the same Mindhead. */
  put(by: string, keys: GivenSshKey[], sign: Signer): void {
    if (keys.length) this.given.set(by, { keys, sign });
    else this.given.delete(by);
    const all = [...this.given.values()].flatMap((g) => g.keys);
    arrange(this.home, all.filter((k, i) => all.findIndex((x) => x.name === k.name) === i), { socket: this.socket, proxied: this.opts.proxied ?? false });
  }

  private serve(client: Socket): void {
    let got = Buffer.alloc(0);
    let turn = Promise.resolve();
    client.on("error", () => client.destroy());
    client.on("data", (chunk) => {
      got = Buffer.concat([got, chunk as Buffer]);
      while (got.length >= 4) {
        const length = got.readUInt32BE(0);
        if (!length || length > MAX_MESSAGE) return void client.destroy();
        if (got.length < 4 + length) return;
        const message = got.subarray(4, 4 + length);
        got = got.subarray(4 + length);
        // The answers go back in the order of the questions.
        turn = turn.then(async () => {
          const answer = await this.answer(message).catch(() => Buffer.from([FAILURE]));
          if (client.writable) client.write(sshString(answer));
        });
      }
    });
  }

  private async answer(message: Buffer): Promise<Buffer> {
    if (message[0] === REQUEST_IDENTITIES) {
      const keys = [...this.given.values()].flatMap((g) => g.keys);
      return Buffer.concat([Buffer.from([IDENTITIES_ANSWER]), u32(keys.length), ...keys.flatMap((k) => [sshString(Buffer.from(blobOf(k), "base64")), sshString(`mindhead:${k.name}`)])]);
    }
    if (message[0] === SIGN_REQUEST) {
      const parts = new SshReader(message.subarray(1));
      const key = parts.string().toString("base64");
      const data = parts.string().toString("base64");
      const from = [...this.given.values()].find((g) => g.keys.some((k) => blobOf(k) === key));
      if (from) return Buffer.concat([Buffer.from([SIGN_RESPONSE]), sshString(Buffer.from((await from.sign({ key, data })).signature, "base64"))]);
    }
    return Buffer.from([FAILURE]);
  }
}
