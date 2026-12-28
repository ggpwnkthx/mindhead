/** Where Mindhead keeps things on the controller's machine. */

import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync } from "node:fs";

const env = process.env;

function dir(path: string): string {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  return path;
}

const root = env.MINDHEAD_HOME;

export const paths = {
  config: () => dir(root ? join(root, "config") : join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "mindhead")),
  state: () => dir(root ? join(root, "state") : join(env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "mindhead")),
  mirrors: () => dir(join(root ? join(root, "data") : join(env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "mindhead"), "mirrors")),
  /** Unix socket paths are limited to about 100 characters, so this one is short. */
  sshControl: () => dir(env.XDG_RUNTIME_DIR ? join(env.XDG_RUNTIME_DIR, "mindhead-ssh") : join(tmpdir(), `mindhead-ssh-${process.getuid?.() ?? 0}`)),
  configFile: () => join(paths.config(), "config.json"),
  secretsFile: () => join(paths.config(), "secrets.json"),
  sshKeysFile: () => join(paths.config(), "ssh-keys.json"),
  loginsFile: () => join(paths.config(), "logins.json"),
  harnessesFile: () => join(paths.config(), "harnesses.json"),
  providersFile: () => join(paths.config(), "providers.json"),
  database: () => join(paths.state(), "mindhead.db"),
  catalogFile: () => join(paths.state(), "models.json"),
  serverFile: () => join(paths.state(), "server.json"),
};
