# Updates

Each time Mindhead starts, it asks the npm registry for the latest version of each harness.

- **New agents** get it, and so do stopped ones when you start them again.
- **Hosts** that had an older version install the new one right away in the background, and
  the old images go once nothing uses them.
- **Running agents that are idle** are started over in it, and their conversation goes on.
  Mindhead only does that if nothing gets lost: Claude Code or Codex said that its turn is
  over, a minute ago or more, and nothing else runs in the workspace. No shell, no dev
  server, no containers, nothing in the background, nobody typing.
- **All others stay as they are** until their next start. "Update" in an agent's menu does it
  at once, after telling you what would end with it. So does `mindhead restart <workspace>`,
  which waits for the end of a turn and, if something would end, names it and asks for
  `--force`. See [restarting](WORKSPACES.md#restarting-with-new-settings).

If a version can't be installed on a host, agents there get the last one that could, and
the window says why. `mindhead harness update` looks for new versions without a restart.

To keep a harness at a version, say so in `harnesses.json`:

```json
[{ "id": "codex", "npm": "@openai/codex@0.180.0" }]
```

Where that file lives, and everything else that can be set, is in
[CONFIGURATION.md](CONFIGURATION.md).
