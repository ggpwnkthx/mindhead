# Developing

```sh
bun run dev                    # the server, rebuilding the UI on every load
bun run typecheck
bun run test                   # quick, no engine needed
bun run test:e2e               # real containers on this machine
MINDHEAD_E2E_HOSTS=local,you@build-server:22 bun run test:e2e
```

The preview and window browser tests use Chrome or Chromium on `PATH`, or a browser set with
`MINDHEAD_E2E_BROWSER`. When there is no browser, the suite prints one line
and skips those tests. Set `MINDHEAD_E2E_REQUIRE_BROWSER=1` to fail the
suite if there is no browser. When the test runner starts Chromium as root or
Chromium can't use its sandbox, it starts Chromium with `--no-sandbox`.

```sh
docker run -d --network host docker.io/chromedp/headless-shell
MINDHEAD_E2E_REQUIRE_BROWSER=1 MINDHEAD_E2E_BROWSER=http://127.0.0.1:9222 bun test tests/e2e/preview.test.ts
```

The test that logs in with a real `ssh` needs a server: an `sshd` on this machine, one that
`MINDHEAD_TEST_SSHD` names, or one in a container. Without any it is skipped.

```sh
MINDHEAD_TEST_SSHD=docker bun test tests/unit/ssh-keys.test.ts
```

### Listening with a screen reader

[tests/screenreader](../tests/screenreader) walks the search with a real screen reader, with
the keys pressed through it, and writes down what it said after each one: NVDA on Windows,
VoiceOver on a Mac, Orca on Linux, whichever the machine has. It is a project of its own
(Node, Playwright and [Guidepup](https://www.guidepup.dev)), so `bun install`, `bun run test`
and the type check don't know it.

On GitHub it is started by hand: Actions, "Screen reader", "Run workflow", or

```sh
gh workflow run screen-reader.yml --ref <branch> -f readers=all -f debug=true
```

What was said is on the run's summary page and in its artifacts (`results/*.md`). A failed
check marks a line to read; the names a screen reader gives to things differ, so read the
transcript before believing either a pass or a failure. The browsers are Playwright's builds
of Chromium, Firefox and WebKit, not Chrome and Safari themselves, and a transcript is what
was sent to the voice, not what a person made of it:
[the checklist in UI.md](UI.md#listening-to-the-search-with-a-screen-reader) is still done by ear.

On a machine of your own, which it changes (`guidepup setup` turns on what the screen reader
needs to be driven):

```sh
cd tests/screenreader && npm ci && npx guidepup setup && npx guidepup install
npx playwright install chromium firefox && npx playwright test --project=chromium
```

On Linux without a desktop, put `xvfb-run -a dbus-run-session --` before the last command,
and use `--project=firefox`: with Orca the driver doesn't find a Chromium window.

A test of the window that only looks at what a component draws first needs no page:
`renderToStaticMarkup`, with [fake-store.ts](../tests/unit/fake-store.ts) in the store's
place. For what happens after that there are two pages, and there shouldn't be a third.
[fake-page.ts](../tests/unit/fake-page.ts) is a stand-in of our own, the first choice: to
type, press keys and click, and to let time go by. It is no browser: it has the elements
React makes, their events and simple selectors, but no layout and no styles.
[view-dom.ts](../tests/unit/view-dom.ts) (`withView`) is happy-dom's DOM, for what needs
more of a browser than that, such as dragging, pointer events or a canvas to put a
stand-in on. Run the tests with `--parallel`, as `bun run test` does: files with different
pages in one process can get in each other's way.

## Demo mode

```sh
bun run dev --demo             # or: mindhead serve --demo [--port 4320]
```

The real server and the real window, with made-up state: no container engine, no hosts,
no logins and no sign-in. It listens on 127.0.0.1 only, and reads and writes nothing of
your configuration. Open http://127.0.0.1:4320. It shows every status a workspace and a
task can have. Writes change the state in memory where that is cheap, and are gone when
it stops.

The code is in [src/demo](../src/demo):

| | |
| --- | --- |
| [state.ts](../src/demo/state.ts) | the `AppState`: projects, hosts, workspaces, tasks, inbox, logins and so on. Times count back from when it starts |
| [code.ts](../src/demo/code.ts) | each project's files, and what each workspace changed. Diffs, logs and the file view come from this |
| [api.ts](../src/demo/api.ts) | the answer to every API method |
| [terminals.ts](../src/demo/terminals.ts) | what a terminal shows |
| [conversations.ts](../src/demo/conversations.ts), [search.ts](../src/demo/search.ts) | what was said and done in each workspace, and the search of it |
| [preview.ts](../src/demo/preview.ts) | the app that the Preview tab shows |
| [backend.ts](../src/demo/backend.ts) | what stands in for the controller |

**A fixture:** add to the lists in `state.ts`. A workspace's changed files go into
`WORK` in `code.ts` under its id, and its counts follow from them. The tests in
[tests/unit/demo.test.ts](../tests/unit/demo.test.ts) check that ids exist and that
no status or task state is left out.

**A method:** `api.ts` is typed from [server/api.ts](../src/server/api.ts), so
`bun run typecheck` fails until a new method has an answer there, in the right shape.
Put longer fixtures in a file of their own in `src/demo/` (say `activity.ts`) and call
it from the table. Change the state through `change()`, which tells the windows. If the
window calls the method and it needs parameters, add some to `PARAMS` in the test.

## Screenshots

```sh
bun run scripts/shot.ts '#/w/w_dark' dark.png --width 1440 --height 900 --theme light
```

It starts a demo of its own on a free port, opens the route in headless Chromium and
writes a PNG. `--wait` says how long to give the page after it has loaded (2500 ms).
Errors of the page are printed. Routes are the window's: `#/`, `#/inbox`,
`#/w/<workspace id>/changes`, `#/p/<project id>/board`, `#/settings/logins`.
[UI.md](UI.md#addresses) has all of them, and says what to look at.

No root is needed. A Chromium on `PATH` is used, or the one in `MINDHEAD_CHROMIUM`.
Otherwise the first run downloads Playwright's (about 100 MB), and on Debian and Ubuntu
unpacks the system libraries and fonts it lacks into `~/.cache/mindhead-browser`. That
needs apt's mirrors and Playwright's download host. In a workspace with a restricted
network, ask for them (`mindhead ask`). Where no browser can be had at all, run the demo
and ask a person to open its port and look; `mindhead serve --demo` in the background is
enough for that.

## The map

[ARCHITECTURE.md](ARCHITECTURE.md) is the map: three programs, one language, and
why each thing is where it is. [SECURITY.md](SECURITY.md) says how a workspace is
closed in.

Everything else a person needs to run it is in [GETTING-STARTED.md](GETTING-STARTED.md).

MIT. The system call filters are Docker's default profile (Apache 2.0), see
[NOTICE](../NOTICE).
