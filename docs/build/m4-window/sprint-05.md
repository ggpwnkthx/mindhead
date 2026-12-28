# M4-S5 Terminal

Milestone: M4 window
Sprint: M4-S5
Depends on: M4-S4
Requirements: API 27-30; ACC 32-36, 51-52; CLS 19-27
Specifications: docs/specs/interfaces/server-interface.md, docs/specs/quality/accessibility.md, docs/specs/window/client-state.md
Tasks: 10
New dependencies: @xterm/xterm (terminal in the window, conventions.md section 2)

## Goal

A person opens the terminal of an agent or a shell in the window, types into it and sees its output.
The window never sends input into a terminal that it does not show, and never keeps input for later.
A screen reader finds the same lines as text.

## Prerequisites

```sh
bun run check
bun run trace M4-S4
podman info --format '{{.Host.Security.Rootless}}'
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0 for each; the trace prints `0 requirements without a test`; `true`.

## Deliveries

- D1: A terminal connection gives the present screen and then the new output (M4-S5-T01, M4-S5-T02).
- D2: The window keeps a terminal across a loss of its connection and a reload (M4-S5-T03, M4-S5-T04, M4-S5-T05, M4-S5-T06).
- D3: The terminal can be used with a keyboard and a screen reader (M4-S5-T07, M4-S5-T08).
- D4: A browser test types a command and reads its output (M4-S5-T03, M4-S5-T10).
- D5: A person opens and ends shells, and drops a file into a terminal (M4-S5-T09).

## Tasks

### M4-S5-T01 Connect a client to one terminal

- Size: medium
- Depends on: none
- Implements: API-27, API-28
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections"; docs/specs/interfaces/link-messages.md section 4, the table "Terminals"
- Files: create `src/shared/api/terminal.ts`; create `src/controller/components/terminal-source.ts`; create `src/server/terminal-connection.ts`; create `src/testing/pty-terminals.ts`; change `src/server/server.ts`; create `src/server/terminal-connection.test.ts`

**Goal.** `/ws/terminal` gives the present screen of one terminal and then its output. This is the thin slice.

**Steps**
1. In `src/shared/api/terminal.ts`, export zod schemas for `TerminalServerMessage`: `{type:"reset",snapshot,cols,rows}`, and `TerminalClientMessage`: `{cols,rows}` with integers. Output and input are binary messages.
2. In `terminal-source.ts`, export `interface TerminalSource { attach(workspaceId: string, terminal: string, listener: TerminalListener): Promise<Outcome<Attachment, "object-not-known" | "not-owner">> }`. `TerminalListener` has `screen(snapshot: string, cols: number, rows: number)`, `output(bytes: Uint8Array)` and `ended(cause: string)`. `Attachment` has `write(bytes): Promise<Outcome<true>>`, `resize(cols, rows): Promise<Outcome<true>>` and `detach()`.
3. Export `linkTerminalSource(controller): TerminalSource`. It uses `term.attach`, `term.detach`, `term.resize` and the terminal input of the link. After the event `terminal.lagged`, it gets a new screen and calls `screen` before more `output` (LNK-25). If a terminal connection already exists for the CLI command `attach` (`grep -rn "ws/terminal" src/server src/cli`), replace it by this code.
4. In `terminal-connection.ts`, accept `/ws/terminal?workspace=&terminal=&version=&client=` with the same access checks as `/ws/events`. Refuse the upgrade with `404` if the terminal is not in the terminals of this workspace. Each other route below `/ws/` gives `404`.
5. Send `reset` first. Keep output that arrives before the answer of `attach`, and send it after `reset` only if the screen does not contain it: `attach` gives a screen that contains all output before it.
6. In `pty-terminals.ts`, export `class PtyTerminals implements TerminalSource`. It starts a real `sh` with the pseudo terminal of `Bun.spawn` in a temporary directory, and keeps the screen with `@xterm/headless` and `@xterm/addon-serialize`. It has `open(workspaceId, argv?)`, `lag(terminal)` and `breakLink()`. Add `terminalSource: TerminalSource` to `ServerParts` of `src/server/server.ts`, so that a test gives the stand-in to `startTestServer` in `parts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-28: each connection gets the screen before all output` | `src/server/terminal-connection.test.ts` | Write text in a shell. Open two connections one after the other. The first message of each is `reset` with the text, `cols` and `rows`. Then new output arrives in binary messages. |
| `API-27: a terminal of a different workspace is refused` | same | The workspace of one agent with the terminal of a second one gives no upgrade. `/ws/zz` gives `404`. |
| `API-28: output during the attachment comes one time` | same | The shell prints numbers all the time. The screen and the output together have each number one time. |

**Acceptance**

```sh
bun test src/server/terminal-connection.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One connection has exactly one attachment, and a closed connection calls `detach`.
- [ ] `src/server/` contains no engine command.

**Common mistakes.** Do not send output of the first milliseconds before `reset`.

### M4-S5-T02 Send input and size to one terminal

- Size: medium
- Depends on: M4-S5-T01
- Implements: API-29, API-30
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections"
- Files: change `src/server/terminal-connection.ts`; change `src/controller/components/terminal-source.ts`; change `src/testing/pty-terminals.ts`; create `src/server/terminal-input.test.ts`; create `tests/e2e/terminal.test.ts`

**Goal.** Input goes to exactly one terminal one time, or the client learns that it did not.

**Steps**
1. A binary message of the client is input. Give it to `Attachment.write` in the sequence of arrival, one after the other.
2. If `write` gives `failure` or `unknown`, close the connection with the code `4001` and the reason `input-failed`. Drop all input that waits for this connection. Do not send any of it again (API-30, LNK-21).
3. A text message must parse as `{cols,rows}` with integers from 2 to 1000 for `cols` and 1 to 1000 for `rows`. A different message changes nothing and closes only this connection with `1007`.
4. If two clients show one terminal, the size of the last message applies. Each client gets a `reset` with the new size.
5. The end of the terminal process sends all output, then closes with the code `4000` and the reason `ended`.
6. The end of the workspace link closes the connections with the code `4002` and the reason `contact-lost`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-29: input and size reach only their terminal` | `src/server/terminal-input.test.ts` | Two shells. `echo one` and the size 100 by 30 go to the first. The second has its screen and size unchanged. |
| `API-29: an incorrect size changes nothing` | same | `{"cols":-1,"rows":10}` and `{"cols":"a"}` leave the size of each terminal. |
| `API-30: failed input closes the connection and is not repeated` | same | `breakLink()` during the input `echo x >> file`. The connection closes with `4001`. After the link is back, the file has at most one line and the shell gets no input. |
| `API-30: input after a failure is dropped` | same | Three messages wait when the first fails. None of the others reaches the shell. |
| `API-28 CMP-25: a real workspace terminal stays after its client leaves` | `tests/e2e/terminal.test.ts` | Start `sleep 1000` in a shell of a workspace, close the connection, open a second one. The screen shows the command, and the process has the same identifier. |

**Acceptance**

```sh
bun test src/server/terminal-input.test.ts
bun test tests/e2e/terminal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The close codes `4000`, `4001` and `4002` are constants in `src/shared/api/terminal.ts`.
- [ ] A slow terminal does not stop the input of a different one.

### M4-S5-T03 Show a terminal and accept input

- Size: medium
- Depends on: M4-S5-T02
- Implements: CLS-19, CLS-20
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input"
- Files: create `src/window/client-state/terminal-connection.ts`; create `src/window/client-state/terminal-view.tsx`; create `src/window/client-state/terminal-display.ts`; change `src/window/navigation/agent-page.tsx`; change `package.json`; change `bun.lock`; create `src/window/client-state/terminal-view.test.tsx`; create `tests/browser/terminal.test.ts`

**Goal.** The view `terminal` of an agent shows its screen, and it accepts input only when this screen is there.

**Steps**
1. Run `bun add --exact @xterm/xterm`. Import its CSS file in `terminal-view.tsx`.
2. In `terminal-display.ts`, export `interface TerminalDisplay { reset(snapshot, cols, rows): void; write(bytes, done: () => void): void; lines(): string[]; focus(): void; blur(): void; size(): { cols: number; rows: number }; onInput(run: (bytes: Uint8Array) => void): void; dispose(): void }` and `xtermDisplay(element): TerminalDisplay`. The unit tests use a display in memory.
3. In `terminal-connection.ts`, export `class TerminalConnection` with `constructor(env, target: { workspace: string; terminal: string })`, `status: "connecting" | "live" | "lost" | "ended"`, `send(bytes): boolean`, `resize(cols, rows)`, `start()` and `stop()`. The status is `live` only after the display has drawn the `reset` of the present connection.
4. `send` gives `false` and does nothing when the status is not `live`.
5. In `terminal-view.tsx`, export `TerminalView({ workspace, terminal })`. For a status that is not `live`, it shows "Input is not available" with the cause, sets the keyboard, the paste, the file drop and `TouchKeys` (`src/window/navigation/touch-keys.tsx`) to off, and gives the display no input handler.
6. Register the view `terminal` with `registerView` of `src/window/navigation/agent-views.ts`. The terminal of the agent is the one with `kind: "agent"`. The item `terminal` of the address selects a different one.
7. Send a new size 100 ms after the last change of the area, from the columns and rows that fit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-19: input is not available before the screen` | `src/window/client-state/terminal-view.test.tsx` | Open the socket and hold `reset`. The view shows the text. After `reset` is drawn, it is gone. After a loss, it is there again. |
| `CLS-20: no control sends input before the screen` | same | Try a key, a paste, each touch key and a file drop before `reset`. The socket got no binary message. |
| `CLS-19: a reload shows the present screen again` | same | Draw the view a second time. A new connection opens, and the input waits for its `reset`. |
| `CLS-19 CLS-20: a person types a command and reads its output` | `tests/browser/terminal.test.ts` | With `PtyTerminals`, type `echo $((6*7))` and Enter. The screen shows `42`. |
| `CLS-20 NAV-49: the touch keys send their bytes` | same | With `touch: true` and the program `cat -v`, each key shows its characters. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-view.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `TerminalConnection.send` writes to the socket.
- [ ] The terminal of a hidden view has no open connection.

**Out of scope.** The loss of a connection (M4-S5-T04), much output (M4-S5-T05, M4-S5-T06) and the text copy (M4-S5-T07).

### M4-S5-T04 Handle the loss of a terminal connection

- Size: medium
- Depends on: M4-S5-T03
- Implements: CLS-21, CLS-22, CLS-23
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input", and section 6, the list of the terminal connection cases for CLS-40
- Files: change `src/window/client-state/terminal-connection.ts`; change `src/window/client-state/terminal-view.tsx`; create `src/window/client-state/terminal-lifecycle.test.tsx`

**Goal.** After a loss, no typed key reaches the program later, and the person knows that a command can be incomplete.

**Steps**
1. Use `retryInterval` of `src/window/client-state/retry.ts` for the tries. Give each try a number, and let each event of an older socket return without an effect.
2. When a live connection is lost, set the status `lost` first, then call `display.blur()` and move the focus to the message of the view. Do not give the focus back to the terminal by itself.
3. Drop each input event during `lost` and `connecting`. The class has no list of input that waits.
4. If the lost connection sent any input, show "The connection was lost. The terminal can contain incomplete input. Look at it before you type." It stays until the person closes it or types into the new screen.
5. The code `4000` gives the status `ended` with the exit code of the terminal, and no new try. The code `4002` and each other loss start new tries.
6. If the state connection refuses the token, stop the tries.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-21: a loss takes the focus out of the terminal` | `src/window/client-state/terminal-lifecycle.test.tsx` | Give the display the focus and close the socket. `blur` ran, and the message has the focus. |
| `CLS-22 CLS-40: input during the interruption is never sent` | same | Type three keys during the loss. After the new `reset`, the socket got none of them. |
| `CLS-23 CLS-40: the message about incomplete input is there` | same | Type `rm -r` and close the socket. The text is there after the recovery. Without earlier input, it is not there. |
| `CLS-19 CLS-40: a loss before the first screen starts a new try` | same | Close the socket before `reset`. The status was never `live`, and one new try starts after 1 second. |
| `CLS-22 CLS-40: a new connection before its screen accepts no input` | same | Open the second socket and hold its `reset`. A key is dropped. |
| `CLS-9 CLS-40: a late event of an old connection has no effect` | same | Send output and `reset` on the old socket after the new one opened. The display does not change. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-lifecycle.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The retry times come from `retry.ts` only.
- [ ] After `stop()`, no timer and no socket stays.

**Common mistakes.** Do not send the input again after a loss, also not the last key.

### M4-S5-T05 Draw output in small parts

- Size: medium
- Depends on: M4-S5-T03
- Implements: CLS-24, CLS-25
- Read: docs/specs/window/client-state.md section 4 "Output that is faster than the display"
- Files: create `src/window/client-state/terminal-output.ts`; change `src/window/client-state/terminal-view.tsx`; change `src/window/client-state/environment.ts`; create `src/window/client-state/terminal-output.test.ts`; create `tests/browser/terminal-burst.test.ts`

**Goal.** A program that writes much does not stop the input of the window.

**Steps**
1. In `environment.ts`, add `frame(run: () => void): () => void` (`requestAnimationFrame`) and `workTime(): number` (`performance.now`).
2. In `terminal-output.ts`, export `FRAME_BUDGET_MS = 4 // CLS-24` and `OUTPUT_LIMIT_BYTES = 262144 // CLS-25`.
3. Export `class TerminalOutput` with `constructor(env, display: TerminalDisplay, onOverflow: () => void)`, `push(bytes: Uint8Array)`, `waiting(): number`, `clear()` and `stop()`.
4. In each frame, write parts of 4096 bytes in the sequence of arrival with `display.write(part, done)`. Start the next part only after `done`. Stop when the time from the start of the frame plus the time of the largest part so far is above `FRAME_BUDGET_MS`. Continue in the next frame.
5. If one part alone needs more than 4 ms, use half its size for the next parts, down to 256 bytes. Double it again after 10 frames below 2 ms.
6. If a `push` makes `waiting()` larger than `OUTPUT_LIMIT_BYTES`, do not keep the new bytes, and call `onOverflow` one time. M4-S5-T06 handles it.
7. A hidden page has no frames. Then the connection closes after 1 second and opens again when the page is visible.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-24: output is written in its sequence in at most 4 ms of a frame` | `src/window/client-state/terminal-output.test.ts` | A display that needs 1 ms for 4096 bytes and a test frame source. 200 KiB of numbered lines come out equal, and no frame has more than 4 ms of work. |
| `CLS-24: a slow display gets smaller parts` | same | A display that needs 6 ms for 4096 bytes gets parts of 2048 bytes, and then the work of a frame is below 4 ms. |
| `CLS-25: at most 256 KiB wait` | same | Push 1 MiB without a frame. `waiting()` is never above 262144, and `onOverflow` ran one time. |
| `CLS-24 CLS-39: the window reacts during a burst` | `tests/browser/terminal-burst.test.ts` | A program writes 1 MiB in each second for 5 seconds. 95 of 100 clicks on a control have their effect in 100 ms, and 95 of 100 measured frames use at most 4 ms for `TerminalOutput`. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-output.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal-burst.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `display.write` is called in `terminal-output.ts` only.
- [ ] No output is written outside a frame.

### M4-S5-T06 Mark omitted output and get a new screen

- Size: medium
- Depends on: M4-S5-T04, M4-S5-T05
- Implements: CLS-26, CLS-27
- Read: docs/specs/window/client-state.md section 4 "Output that is faster than the display", last paragraphs
- Files: change `src/window/client-state/terminal-output.ts`; change `src/window/client-state/terminal-connection.ts`; change `src/window/client-state/terminal-view.tsx`; create `src/window/client-state/terminal-gap.test.tsx`

**Goal.** After omitted output, the person sees a gap mark, and the terminal shows a correct screen before more output.

**Steps**
1. When `onOverflow` runs, call `clear()`, drop all bytes of this connection, set `status` to `connecting` and close the socket. A new connection gives a new `reset`, which is the new terminal screen (API-28). Start it at once, not after a retry interval.
2. Input is not available from the overflow until the new `reset` is drawn (CLS-19).
3. After the new screen, show the gap mark above the terminal: "Mindhead omitted output here. The program wrote faster than the window can show it." It stays until the person closes it, with the time of the gap.
4. Two gaps in 10 seconds give one mark with the number of gaps. After three overflows in 10 seconds, wait 1 second before the next connection.
5. A `reset` that the server sends in a live connection (after `terminal.lagged`) uses the same mark: clear the waiting output, draw the screen, then show later output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-26: omitted output shows the gap mark` | `src/window/client-state/terminal-gap.test.tsx` | Push more than the limit. After the new screen, the mark is there with its time. |
| `CLS-27: the new screen comes before more output` | same | Hold the new `reset` and send output of the old socket. The display shows none of it. After `reset`, the next output is drawn after the screen. |
| `CLS-26 CLS-27: a reset of the server is a gap` | same | A second `reset` in a live connection clears the waiting bytes, draws the screen and shows the mark. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-gap.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The screen after a gap is equal to the screen of the supervisor.
- [ ] A gap does not show the message about incomplete input, unless input was sent and not confirmed.

### M4-S5-T07 Give the terminal a text copy

- Size: medium
- Depends on: M4-S5-T05
- Implements: ACC-32, ACC-33, ACC-51, ACC-52
- Read: docs/specs/quality/accessibility.md section 4.6
- Files: create `src/window/client-state/text-copy.tsx`; change `src/window/client-state/terminal-display.ts`; change `src/window/client-state/terminal-view.tsx`; change `src/window/window.css`; create `src/window/client-state/text-copy.test.tsx`; create `tests/browser/text-copy.test.ts`

**Goal.** A screen reader finds each line of the terminal and its history as text, without a setting.

**Steps**
1. In `terminal-display.ts`, `lines()` gives all lines of the buffer, history first, without spaces at the end. A line that the terminal wraps is one line.
2. In `text-copy.tsx`, export `TextCopy({ display, output })`: a `<div role="document" aria-label="Terminal text">` with one `<div>` for each line. It is always in the page when the terminal is.
3. Compute the copy again 1 second after the last output: `TEXT_COPY_DELAY_MS = 900 // ACC-33: 1 second with the time to draw`. During continuous output, compute it at most each 5 seconds.
4. Change only the lines that are different. Keep the elements of equal lines, so that the position of a screen reader stays.
5. In `window.css`, the class `only-screen-reader` puts the copy out of sight with `clip-path: inset(50%)`, `position: absolute`, 1 pixel of size and `overflow: hidden`. Do not use `display: none`, `visibility: hidden` or `aria-hidden`.
6. The drawn area of the terminal library has `aria-hidden="true"`, except its input field. The input field has the name "Terminal input of <agent>".
7. The copy has no live region. M4-S5-T08 has the spoken output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-32 ACC-33: the copy has each line 1 second after the output stops` | `src/window/client-state/text-copy.test.tsx` | Write 500 numbered lines. After `advance(1000)`, the lines of the copy are equal to `display.lines()`. |
| `ACC-33: equal lines keep their element` | same | One more line of output. The elements of the 500 earlier lines are the same objects. |
| `ACC-51: the copy is there without a setting` | same | With empty storages, the copy is in the page at the first screen. |
| `ACC-32 ACC-51: a new profile has the text copy in the accessibility tree` | `tests/browser/text-copy.test.ts` | Print 500 lines in a real shell. The accessibility tree of the browser has the first and the last line. |
| `ACC-52: the copy is not visible` | same | The picture of the view with the copy is equal to the picture after the copy is removed from the page. |

**Acceptance**

```sh
bun test src/window/client-state/text-copy.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/text-copy.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The copy adds no second scroll area and no Tab stop.
- [ ] The copy of a terminal with 10000 lines takes less than 100 ms of one task, or is computed in parts.

### M4-S5-T08 Speak new output and the loss of input

- Size: medium
- Depends on: M4-S5-T06, M4-S5-T07
- Implements: ACC-34, ACC-35, ACC-36
- Read: docs/specs/quality/accessibility.md section 4.5 with table 1, and section 4.6
- Files: create `src/window/accessibility/announcer.tsx`; create `src/window/client-state/spoken-output.tsx`; change `src/window/client-state/terminal-view.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/client-state/spoken-output.test.tsx`; create `tests/browser/terminal-speech.test.ts`

**Goal.** A person with a screen reader can let the window speak new output, and always hears when the terminal does not accept input.

**Steps**
1. In `announcer.tsx`, export `Announcer` with one polite and one assertive live region, which `Shell` draws one time, and `announce(text: string, kind: "polite" | "assertive")`. An equal text two times in sequence is spoken again, because the region is empty for 100 ms between them. M4-S11 uses this file for all announcements.
2. In `spoken-output.tsx`, export `SpokenOutput({ display, output })`: a button "Speak new output" with `aria-pressed`. It is off when the view opens, and it is not in the preferences.
3. With the button on, wait until the output stops for 1 second. Then announce the new lines since the last announcement, at most the last 10 (`SPOKEN_LINES = 10 // ACC-35`). If there were more, start with "<n> lines omitted."
4. A line that changed in place, for example a progress bar, counts one time with its last text.
5. When the status of the terminal connection leaves `live` and the terminal has or had the focus, announce "Terminal input is not available." one time as polite. When it is `live` again, announce "Terminal input is available."
6. The input field gets `aria-disabled="true"` and `aria-describedby` with the message of the view when the input is not available.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-34: new output is silent until the control is on` | `src/window/client-state/spoken-output.test.tsx` | 100 lines with the control off give no announcement. The control starts off after each new view. |
| `ACC-35: one announcement has at most 10 lines` | same | With the control on, 100 lines give one announcement with "90 lines omitted." and the last 10 lines. |
| `ACC-35: continuous output is not spoken` | same | A line each 200 ms for 10 seconds gives no announcement before the pause. |
| `ACC-36: a loss of input is spoken one time` | same | With the focus in the terminal, close the socket. The polite region has the text one time, also after three failed tries, and the input field is `aria-disabled`. |
| `ACC-34 ACC-36: the accessibility tree has the control and the state` | `tests/browser/terminal-speech.test.ts` | The tree has a button "Speak new output" that is not pressed. After the loss, the input field is disabled in the tree. |

**Acceptance**

```sh
bun test src/window/client-state/spoken-output.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal-speech.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window has exactly two live regions.
- [ ] No terminal output is in a live region with the control off.

### M4-S5-T09 Open shells and drop files

- Size: medium
- Depends on: M4-S5-T04
- Implements: none
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input", last paragraph; docs/specs/interfaces/server-interface.md section 4, rows `terminal.shell`, `terminal.close` and `file.write`
- Files: create `src/window/client-state/shell-view.tsx`; create `src/window/client-state/terminal-drop.ts`; change `src/window/client-state/terminal-view.tsx`; change `src/server/handlers.ts`; create `src/window/client-state/terminal-drop.test.tsx`

**Goal.** A person opens and ends shells of a workspace, and gives an agent a file by a drop or a paste.

**Steps**
1. In `shell-view.tsx`, export `ShellView` and register it for the view `shell`. It shows a set of tabs with each terminal of `kind` `shell`, `setup` and `command`, its title and its exit code. "New shell" sends `terminal.shell` and selects the new one through the item `terminal` of the address. "End" sends `terminal.close` after a question if the program runs.
2. A terminal that ended stays with its last screen until the person closes its tab.
3. Add the handler `file.write` to `HANDLERS` if it is still in `LATER_METHODS`. It sends `fs.write` on the link with the path, the data and the version. Without a version, the file must be absent. Remove the name from the list.
4. In `terminal-drop.ts`, export `dropFile(calls, workspaceId, file: File): Promise<Outcome<string>>`. The path is `/home/agent/drops/<name>`. The name keeps only letters, digits, `.`, `_` and `-`, each other character becomes `-`, and it has at most 100 characters. If the file exists (`file-conflict`), try `<name>-2`, up to `-99`.
5. A file above 20 MiB is refused before the upload with its size and the limit (`DROP_LIMIT_BYTES = 20971520`).
6. After success, type the path into the terminal with a space after it, only if the connection is still the same live one. If not, show the path as text to copy. Quote nothing, because the name has no special character.
7. During the upload, the view shows the name and the progress. A failure shows its cause and types nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a dropped file is saved and its path is typed` | `src/window/client-state/terminal-drop.test.tsx` | Drop `a b;$(x).png`. `file.write` gets `/home/agent/drops/a-b---x-.png`, and the socket gets this path and a space. |
| `a file with the name of a different one gets a number` | same | The first answer is `file-conflict`. The second path ends in `-2`. |
| `a path is not typed after a loss` | same | The connection is lost during the upload. No input goes out, and the path is on the screen. |
| `a shell opens in a tab and ends after a question` | same | `terminal.shell` gives a new tab. "End" of a running program asks first. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-drop.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The typed path contains only the characters of step 4 and `/`.
- [ ] `git status` in the workspace does not show the file.

**Common mistakes.** Do not type Enter after the path.

### M4-S5-T10 Demonstrate a terminal in the window

- Size: small
- Depends on: M4-S5-T08, M4-S5-T09
- Implements: none
- Read: docs/build/conventions.md sections 6.4 and 8
- Files: create `scripts/dev/demo-m4-s5.ts`; create `tests/browser/terminal-workspace.test.ts`; create `tests/e2e/drop.test.ts`

**Goal.** A person types in a real workspace through a real browser.

**Steps**
1. The browser test needs an engine and a browser. It uses `podman@local` through `src/testing/e2e-target.ts` and `BrowserTarget` of `src/testing/browser.ts`. A missing engine fails the test.
2. The demonstration starts `dist/mindhead serve`, makes a workspace with the harness `scripted` and opens its page in a headless browser.
3. Step 1: type `$ echo hello` as a prompt into the agent terminal and print the line `hello`. Step 2: open a shell, type `id` and print the line. Step 3: load the page again and print that the same line is there. Step 4: end the link program of the workspace, type a key, and print the message about the loss and the screen without this key. Step 5: print the first lines of the text copy.
4. Print `STEP <n> OK: <text>` for each step and `M4-S5 DEMO PASSED` as the last line. With `--keep`, print a sign-in link and wait for Enter.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-28 CLS-19: a command in a real workspace shows its output after a reload` | `tests/browser/terminal-workspace.test.ts` | Type `id` in a shell. The screen has `uid=59000`. Load the page again. The same line is there. |
| `a dropped file is in the workspace` | `tests/e2e/drop.test.ts` | `file.write` to `/home/agent/drops/x.txt` in a real workspace. The file has the contents, and a second write without a version gives `file-conflict`. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal-workspace.test.ts
bun test tests/e2e/drop.test.ts
bun scripts/dev/demo-m4-s5.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M4-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration removes its workspace and its directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| ACC-36 | A real screen reader says that the input is not available. | M6-S9 |
| ACC-35 | The transcript of a real screen reader has at most 10 lines for one announcement. | M6-S9 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S5
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s5.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows `uid=59000`. Step 4 shows "The terminal can contain incomplete input." The last line is `M4-S5 DEMO PASSED`.
