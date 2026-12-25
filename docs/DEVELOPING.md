# Developing

```sh
bun run dev                    # the server, rebuilding the UI on every load
bun run typecheck
bun run test                   # quick, no engine needed
bun run test:e2e               # real containers on this machine
MINDHEAD_E2E_HOSTS=local,you@build-server:22 bun run test:e2e
```

[ARCHITECTURE.md](ARCHITECTURE.md) is the map: three programs, one language, and
why each thing is where it is. [SECURITY.md](SECURITY.md) says how a workspace is
closed in.

Everything else a person needs to run it is in [GETTING-STARTED.md](GETTING-STARTED.md).

MIT. The system call filters are Docker's default profile (Apache 2.0), see
[NOTICE](../NOTICE).
