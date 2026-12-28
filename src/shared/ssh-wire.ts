/** How SSH writes things down: strings with their length in front, and public keys made of them. */

import { createHash } from "node:crypto";

export function u32(n: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(n);
  return out;
}

export function sshString(data: Uint8Array | string): Buffer {
  const bytes = Buffer.from(data as string);
  return Buffer.concat([u32(bytes.length), bytes]);
}

/** Reads what the two above write. Throws where the data ends too early. */
export class SshReader {
  private at = 0;

  constructor(private readonly data: Buffer) {}

  u32(): number {
    const n = this.data.readUInt32BE(this.at);
    this.at += 4;
    return n;
  }

  string(): Buffer {
    const length = this.u32();
    if (this.at + length > this.data.length) throw new Error("the data ends too early");
    return this.data.subarray(this.at, (this.at += length));
  }
}

export const ED25519 = "ssh-ed25519";

/** An ed25519 key's public half, out of its 32 bytes. */
export const publicBlob = (raw: Uint8Array): Buffer => Buffer.concat([sshString(ED25519), sshString(raw)]);

/** The same for a signature's 64 bytes. */
export const signatureBlob = publicBlob;

/** As `ssh-keygen -l` shows it. */
export const fingerprint = (blob: Uint8Array): string => `SHA256:${createHash("sha256").update(blob).digest("base64").replace(/=+$/, "")}`;
