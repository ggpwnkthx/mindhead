# The preview and its bridge

Group: As-built
Identifier: PRV

## 1. Purpose

The preview shows a person what an agent built, next to the agent.
The person can point at an element and see the errors of the page.
The page is code that an agent wrote, thus the window does not trust it.

## 2. Scope

This specification includes:

- the preview proxy and the script that it adds to pages
- how the script collects errors
- how the window finds the workspace file for an error or element
- how a person picks an element
- the messages between the window and the page.

It does not include:

- the forwarded connections on the link. Refer to `as-built/transport.md`.
- the local listener of a forward. No specification includes it.
- the screenshot editor, except for PRV-34 and PRV-35. No specification includes it.
- how the controller sends a message to an agent. Refer to `as-built/delivery.md`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| window | The Mindhead user interface in a browser tab. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| link | The data connection between the controller and one supervisor. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| forwarded connection | One TCP connection that goes through the link. |
| preview | The part of the window that shows a port of a workspace. |
| forward | The local port that leads to a port of a workspace. |
| preview proxy | The HTTP server in front of a forward that adds the script. |
| script | The Mindhead program that runs in the page that the preview shows. |
| bridge | The part of the window that sends messages to the script and receives them. |
| bridge request | A message of the window that needs an answer from the script, for example `pick` or `capture`. |
| page frame | An HTML frame in the page that the preview shows. |
| workspace server | A program in a workspace that answers HTTP requests on a port. |

## 4. Requirements

### The preview proxy

- **PRV-1** The preview proxy must listen on a different local port than the forward, on loopback addresses only.
- **PRV-2** The preview proxy must add the script only to HTML documents that a page or a page frame loads.
- **PRV-3** The preview proxy must add the script before all other elements in the `head` of the document.
- **PRV-4** The preview proxy must send all other answers without changes, except the redirects in PRV-7.
- **PRV-5** The preview proxy must pass WebSocket traffic in both directions.
- **PRV-6** The preview proxy must send the parts of a page when they arrive, and must hold back at most 128 KiB.
- **PRV-7** If the workspace server redirects to its own port, the preview proxy must keep the browser in the preview.
- **PRV-8** The preview proxy must add only the necessary exceptions for Mindhead to the `Content-Security-Policy` of a page.
- **PRV-9** If the workspace server ends an answer too early, the preview proxy must break the connection to the browser.
- **PRV-10** When the forward closes, the preview proxy must close the preview.
- **PRV-11** When the forward opens again, the preview proxy must use the same preview address if that port is free.

### The script and the bridge

- **PRV-12** The script must send messages only to a parent window at an address of Mindhead.
- **PRV-13** The bridge must accept messages only from the preview origin and the HTML frame that it made.
- **PRV-14** The window must examine each message from the page and cut its values to fixed limits.
- **PRV-15** If the page goes away, the bridge must end each incomplete bridge request with an error.
- **PRV-16** When a person cancels a pick, the bridge must end it immediately, also without an answer.
- **PRV-17** The bridge must accept a shortcut from the page only if the preview frame has the keyboard focus.
- **PRV-18** If a loaded page is silent for 2.5 seconds and none connected before, the window must use the forward.

### Errors

- **PRV-19** The script must collect these errors from the time it starts:

  - uncaught errors and unhandled rejections
  - `console.error` and `console.warn` calls
  - failed requests and resources that did not load
  - blocks of the `Content-Security-Policy`.
- **PRV-20** The script must keep one entry with a count for a repeated error, and at most 300 different errors.
- **PRV-21** When a page goes away, the script must send the errors that it did not send yet.
- **PRV-22** The script must collect errors from a page frame only if an open preview of the workspace serves it.
- **PRV-23** The script must give an error from a page frame the origin that the browser reports for that page frame.
- **PRV-24** The window must send errors to an agent by itself only if the person switched this on.
- **PRV-25** The window must not send errors by itself unless the agent is idle and no message waits.

### Source files

- **PRV-26** The script must not read a source map from a different origin than that of the page.
- **PRV-27** If a source map names a place, the script must report the original file and line.
- **PRV-28** The window must link to a file only if that file exists in the workspace.

### Pick an element

- **PRV-29** In a pick, the script must keep the click and key events of the pick from the page.
- **PRV-30** The script must let the person pick with the mouse, or with the arrow keys and Enter.
- **PRV-31** When the person presses Escape in a pick, the script must end the pick without an element.
- **PRV-32** The script must make a selector that leads only to the picked element at the time of the pick.

### What goes to the agent

- **PRV-33** In a message to the agent, the window must quote page text so that the text cannot end the quote.
- **PRV-34** The window must refuse a picture that is not a PNG with at most 8192 pixels on each side.
- **PRV-35** In the PNG that a person downloads, the window must not include the pixels that the person blacked out.

## 5. Verification

| Requirement | Test |
| --- | --- |
| PRV-1 | `tests/unit/preview-proxy.test.ts:333`. No test for the loopback addresses. |
| PRV-2 | `tests/unit/preview-proxy.test.ts:104` |
| PRV-3 | `tests/unit/preview-proxy.test.ts:53`, `tests/unit/preview-proxy.test.ts:259` |
| PRV-4 | `tests/unit/preview-proxy.test.ts:104`, `tests/unit/preview-proxy.test.ts:125` |
| PRV-5 | `tests/unit/preview-proxy.test.ts:196` |
| PRV-6 | `tests/unit/preview-proxy.test.ts:92`. No test for the limit of 128 KiB. |
| PRV-7 | `tests/unit/preview-proxy.test.ts:220` |
| PRV-8 | `tests/unit/preview-proxy.test.ts:232`, `tests/unit/preview-proxy.test.ts:245` |
| PRV-9 | `tests/unit/preview-proxy.test.ts:210` |
| PRV-10 | `tests/unit/preview-proxy.test.ts:277`, `tests/unit/preview-proxy.test.ts:333` |
| PRV-11 | `tests/unit/preview-proxy.test.ts:277` |
| PRV-12 | No test for the script. `tests/unit/preview-proxy.test.ts:277` is a test of the list of origins. |
| PRV-13 | `tests/unit/preview-bridge.test.ts:77` |
| PRV-14 | `tests/unit/preview-bridge.test.ts:45` |
| PRV-15 | `tests/unit/preview-bridge.test.ts:126` |
| PRV-16 | `tests/unit/preview-bridge.test.ts:151` |
| PRV-17 | `tests/unit/preview-bridge.test.ts:236`, `tests/e2e/preview.test.ts:420` |
| PRV-18 | No test |
| PRV-19 | `tests/e2e/preview.test.ts:224` |
| PRV-20 | `tests/unit/preview-bridge.test.ts:251` |
| PRV-21 | `tests/unit/preview-bridge.test.ts:108`, `tests/e2e/preview.test.ts:340` |
| PRV-22 | `tests/unit/preview-bridge.test.ts:395`, `tests/e2e/preview.test.ts:347` |
| PRV-23 | `tests/unit/preview-bridge.test.ts:388` |
| PRV-24 | `tests/unit/preview-web.test.ts:169` |
| PRV-25 | `tests/unit/preview-web.test.ts:130` |
| PRV-26 | No test |
| PRV-27 | `tests/unit/preview-bridge.test.ts:364` |
| PRV-28 | `tests/unit/preview-web.test.ts:242` |
| PRV-29 | `tests/e2e/preview.test.ts:273` |
| PRV-30 | `tests/e2e/preview.test.ts:273`, `tests/e2e/preview.test.ts:291` |
| PRV-31 | `tests/e2e/preview.test.ts:291` |
| PRV-32 | `tests/unit/preview-bridge.test.ts:332` |
| PRV-33 | `tests/unit/preview-web.test.ts:46`, `tests/unit/preview-web.test.ts:60` |
| PRV-34 | `tests/unit/preview-bridge.test.ts:45` |
| PRV-35 | `tests/e2e/preview.test.ts:458` |

## 6. Sources

| Requirement | Source |
| --- | --- |
| PRV-1 | `src/core/preview.ts:145`, `src/core/forwards.ts:194` |
| PRV-2 | `src/core/preview.ts:274`, `src/core/preview.ts:298` |
| PRV-3 | `src/core/preview.ts:591` |
| PRV-4 | `src/core/preview.ts:246`, `src/core/preview.ts:282` |
| PRV-5 | `src/core/preview.ts:266` |
| PRV-6 | `src/core/preview.ts:567` |
| PRV-7 | `src/core/preview.ts:505` |
| PRV-8 | `src/core/preview.ts:538` |
| PRV-9 | `src/core/preview.ts:290` |
| PRV-10 | `src/core/preview.ts:127` |
| PRV-11 | `src/core/preview.ts:112`, `src/core/preview.ts:145` |
| PRV-12 | `src/preview/inject.ts:31`, `src/preview/inject.ts:151`, `src/server/server.ts:123`, `src/server/server.ts:205` |
| PRV-13 | `src/web/preview-bridge.ts:142` |
| PRV-14 | `src/shared/preview.ts:261` |
| PRV-15 | `src/web/preview-bridge.ts:203` |
| PRV-16 | `src/web/preview-bridge.ts:89` |
| PRV-17 | `src/web/preview-bridge.ts:197` |
| PRV-18 | `src/web/views/preview.tsx:114`, `src/web/views/preview.tsx:242` |
| PRV-19 | `src/preview/errors.ts:134` |
| PRV-20 | `src/preview/errors.ts:34`, `src/shared/preview.ts:23` |
| PRV-21 | `src/preview/inject.ts:99` |
| PRV-22 | `src/preview/frames.ts:100`, `src/preview/inject.ts:143` |
| PRV-23 | `src/preview/frames.ts:103` |
| PRV-24 | `src/web/views/preview/telling.ts:34`, `src/web/views/preview.tsx:98` |
| PRV-25 | `src/web/views/preview/errors.ts:115` |
| PRV-26 | `src/preview/source-map.ts:53`, `src/preview/source-map.ts:64` |
| PRV-27 | `src/preview/source-map.ts:11`, `src/preview/source-map.ts:65` |
| PRV-28 | `src/web/views/preview/places.ts:39`, `src/web/views/preview/place.tsx:17` |
| PRV-29 | `src/preview/pick.ts:24`, `src/preview/pick.ts:65` |
| PRV-30 | `src/preview/pick.ts:68`, `src/preview/pick.ts:75` |
| PRV-31 | `src/preview/pick.ts:76` |
| PRV-32 | `src/preview/selector.ts:49` |
| PRV-33 | `src/web/views/preview/message.ts:74` |
| PRV-34 | `src/shared/preview.ts:244` |
| PRV-35 | `src/web/views/preview/shot-export.ts:87` |

## 7. Open items

1. The preview sends the cookies of `localhost` to the workspace server.
   The preview proxy sends the head of each request without a change (`src/core/preview.ts:246`).
   A browser sends the cookies of `localhost` to all ports of that name.
   A cookie of a different program on the machine of the person can thus reach the code of an agent.
   `docs/SECURITY.md:514` gives this browser rule for the decision that the Mindhead token is not a cookie.
   A person must decide if the preview proxy must remove cookies, or use a different host name for each preview.

2. A pick with the arrow keys gives a screen reader no feedback about the element that waits.
   The highlight box and its label have `aria-hidden` (`src/preview/pick.ts:126`, `src/preview/pick.ts:129`).
   The key handler and the draw function send no message to a live region (`src/preview/pick.ts:75`, `src/preview/pick.ts:91`).

3. No test shows that the script stays silent for a parent that is not a Mindhead window. Refer to PRV-12.
