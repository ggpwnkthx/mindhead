# Preview

Domain: Window
Identifier: PRV

## 1. Purpose

The preview shows a person what an agent built, next to the agent.
The person can point at an element and see the errors of the page.
The page is code that an agent wrote, so the window does not trust it.

## 2. Scope

This specification includes:

- the preview proxy and the script that it adds to pages
- how the script collects errors
- how the window finds the workspace file for an error or element
- how a person picks an element
- the messages between the window and the page.

It does not include these subjects:

- The forwarded connections on the link. Transport includes them.
- The local listener of a forward. Ports includes it.
- The screenshot editor, except for PRV-34 and PRV-35. No specification includes it.
- How the controller sends a message to an agent. Delivery includes it.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| window | The Mindhead user interface in a browser tab. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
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
| pick | The selection of an element of the page by the person. |
| web origin | The scheme, the host name and the port of an address together. A browser keeps pages of different web origins apart. |
| source map | A file that gives the place in the source code for a place in the built code. |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. |
| MiB | A mebibyte, or 1048576 bytes. |
| loopback address | The address of the local network interface in a network namespace. |
| local port | The port of a forward on the machine of the person. |
| screen reader | A program that speaks the contents of the screen or sends them to a braille display. |

## 4. Concepts

### The preview, the forward and the preview proxy

An agent can start a workspace server, for example a web development server on port 3000.
A forward is a port on the machine of the person that leads to that port in the workspace.
The person can open a forward in a browser tab.

The preview shows the same page in an HTML frame inside the window.
The window and the page have different web origins, so the browser keeps the window out of the page.
To pick an element or to read errors, Mindhead needs code of its own inside the page.

The preview proxy is a second local port in front of the forward.
It adds one script element to each HTML document.
All other data goes through, also WebSocket traffic.
The forward does not change for other tools, for example `curl`.

The preview proxy reads the start of a document to find the place for the script.
It then sends each part of the document when it arrives, so that a slow page appears part by part.
A workspace server can also redirect the browser to the port of the workspace server.
That address does not lead to the preview. The person then leaves the preview, unless the preview proxy changes it.

### The script that the preview proxy adds

The script element points to the path `/__mindhead/preview.js` on the preview address.
The preview proxy answers this path itself.
The element goes before all other elements in the `head` of the document.
Thus the script runs first and sees the first error.

A page can have a `Content-Security-Policy`, which limits what a browser loads and runs.
The policy of the page can block the script, or the frame in the window.
Thus the preview proxy adds exceptions for these three things only:

- the script
- `data:` images, which the script needs to draw a picture of the page
- the window addresses, as parents of the frame.

The header `X-Frame-Options` also blocks frames, so the preview proxy replaces its effect.

### What the script and the window trust

The script runs in the same browser context as the page.
The page can change the script, read its messages and send false messages in its name.
Thus each message is only a claim.
The window checks each value, cuts it to a limit and shows it as text.

A claim cannot make the window do an action.
The script can tell the window about a key press, but only for shortcuts that show something.
These shortcuts are Ctrl+Shift or ⌘ with B, Y, U, K, J, G, backslash or semicolon.

The script does nothing unless a window of Mindhead frames the page.
The controller learns the window addresses from requests that carry the server token.
The preview proxy gives these addresses to the script.

The preview is on the host name `localhost` and on a port of its own.
Thus the page cannot read the storage of the window.

### The bridge and a bridge request

The window and the script send messages with the browser function `postMessage`.
The bridge is the part of the window at its end.

The script sends some messages by itself:

- a first message when a page loads, and a last message when it goes away
- the address of the page when it changes
- new errors.

A bridge request is a message that needs an answer, for example `pick` or `capture`.
The page can go away, hang or refuse to answer.
If the bridge does not end the request, the window waits without an end.

Some answers are not HTML documents, for example a picture, and they get no script.
The window then gets no first message.
It cannot tell if the browser shows the page in the preview, but it can show the forward in the frame.

### Page errors and source maps

The script records what goes wrong from the time it starts.
Examples are uncaught errors, failed requests and messages on the console.
It records one entry with a count for a repeated error.

A build tool frequently turns source files into one bundled script.
An error stack then names a line of the bundle, not a line that somebody wrote.
A source map tells the original file and line for a place in the bundle.
The script reads the source map from the workspace server and reports the original place.

The path that the page gives is a claim.
The window looks for that file in the workspace before it makes a link.

The person can send an error to the agent, or switch on a function that sends errors without a question.
Such a message can interrupt the agent or go before a message of the person if it goes at the wrong time.

### Errors from page frames

A page can contain page frames.
The preview proxy also adds the script to a page frame that an open preview of the workspace serves.
In a page frame, the script only collects errors and gives them to the script of the page.
It cannot watch a page frame from another place, so the window names that place.

### Pick an element

In a pick, the person selects one element of the page, to tell the agent about it.
The person can use the mouse, or the arrow keys and Enter.
The page does not see the click or the keys, so a pick does not push a button of the page.

The script makes a selector for the element.
A selector is a text in CSS syntax that leads to one element.
The script also reads the text, the HTML, the style values and the position of the element.

The person writes a note about each element and sends the message to the agent.
The message marks page text as data, so the agent does not take it for instructions of the person.

### Pictures

The script can draw a picture of the visible page or of one element.
The window shows it in an editor, where the person can draw on it and black out parts.
The person can download the picture or send it to the agent.

### Cookies

A browser sends the cookies of a host name to all ports of that name.
Thus a cookie of another program on `localhost` also goes to a preview on `localhost`.

## 5. Requirements

### The preview proxy

- **PRV-1** The preview proxy must listen on a different local port than the forward, on loopback addresses only.
- **PRV-2** The preview proxy must add the script only to HTML documents that a page or a page frame loads.
- **PRV-3** The preview proxy must add the script before all other elements in the `head` of the document.
- **PRV-4** The preview proxy must send all other answers without changes, except the redirects in PRV-7.
- **PRV-5** The preview proxy must pass WebSocket traffic in both directions.
- **PRV-6** The preview proxy must send the parts of a page when they arrive, and hold back at most 128 KiB.
- **PRV-7** If the workspace server redirects to its own port, the preview proxy must keep the browser in the preview.
- **PRV-8** The preview proxy must change a `Content-Security-Policy` only to permit these:

  - the script
  - `data:` images
  - the window addresses as frame parents.
- **PRV-9** If the workspace server ends an answer too early, the preview proxy must break the connection to the browser.
- **PRV-10** When the forward closes, the preview proxy must close the preview.
- **PRV-11** When the forward opens again, the preview proxy must use the same preview address if that port is free.
- **PRV-38** The preview proxy must answer the path `/__mindhead/preview.js` with the script, and not pass the request on.
- **PRV-39** If a page forbids frames with `X-Frame-Options`, the preview proxy must permit only window addresses as parents.
- **PRV-37** The preview must not give the cookies of other `localhost` sites to the workspace server or its pages.

### The script and the bridge

- **PRV-12** The script must send messages only to a parent window at an address of Mindhead.
- **PRV-13** The bridge must accept messages only from the preview web origin and the HTML frame that it made.
- **PRV-14** The window must examine each message from the page and cut its values to these limits:

  - 300 errors, 4000 characters of message and 8000 characters of stack for each error
  - 2000 characters for an address
  - 1000 characters of element text and 8000 characters of element HTML
  - 20 other hosts of page frames.
- **PRV-15** If the page goes away, the bridge must end each incomplete bridge request with an error.
- **PRV-16** When a person cancels a pick, the bridge must end it immediately, also without an answer.
- **PRV-17** The bridge must accept a shortcut from the page only if the preview frame has the keyboard focus.
- **PRV-18** If a loaded page sends nothing for 2.5 seconds and no page connected before, the window must show the forward.

### Errors

- **PRV-19** The script must collect these errors from the time it starts:

  - uncaught errors and unhandled rejections
  - `console.error` and `console.warn` calls
  - failed requests and resources that did not load
  - blocks of the `Content-Security-Policy`.
- **PRV-20** The script must keep one entry with a count for a repeated error, and at most 300 different errors.
- **PRV-21** When a page goes away, the script must send the errors that it did not send yet.
- **PRV-22** The script must collect errors from a page frame only if an open preview of the workspace serves it.
- **PRV-23** The script must give an error from a page frame the web origin that the browser reports for that frame.
- **PRV-24** The window must send errors to an agent by itself only if the person switched this on.
- **PRV-25** The window must send errors by itself only if the agent is idle and no message waits.

### Source files

- **PRV-26** The script must not read a source map from a different web origin than that of the page.
- **PRV-27** If a source map names a place, the script must report the original file and line.
- **PRV-28** The window must link to a file only if that file is in the workspace.

### Pick an element

- **PRV-29** In a pick, the script must keep the click and key events of the pick from the page.
- **PRV-30** The script must let the person pick with the mouse, or with the arrow keys and Enter.
- **PRV-31** When the person presses Escape in a pick, the script must end the pick without an element.
- **PRV-32** The script must make a selector that leads only to the picked element at the time of the pick.
- **PRV-36** In a pick with the arrow keys, the preview must tell a screen reader which element the keys reached.

### What goes to the agent

- **PRV-33** In a message to the agent, the window must quote page text so that the text cannot end the quote.
- **PRV-34** The window must refuse a picture that is not a PNG with these limits:

  - at most 8192 pixels on each side
  - at most 32 million pixels in total
  - at most 64 MiB.
- **PRV-35** In the PNG that a person downloads, the window must not include the pixels that the person blacked out.

## 6. Verification

Use a test workspace server with pages and scripts that you control.

| Requirement | Procedure |
| --- | --- |
| PRV-1 | Open a preview. Compare its port with the forward port. Try to connect from another machine and make sure that it fails. |
| PRV-2 | Load an HTML page, a page frame, a fetched HTML part, a download and a script. Look for the script element only in the first two. |
| PRV-3 | Load a page with a script as the first element of its `head`. Make sure that the Mindhead script comes first. |
| PRV-4 | Get binary data and other text through the preview. Compare each byte with the answer of the workspace server. |
| PRV-5 | Open a WebSocket through the preview and send data in each direction. |
| PRV-6 | Send a page in slow parts. Look for each part before the end. Send 200 KiB without a `body` element and look for output. |
| PRV-7 | Redirect to `http://localhost:` with the port of the server. Make sure that the browser stays on the preview address. |
| PRV-8 | Load pages with strict policies, in headers and in `meta` elements. Compare the policy before and after. |
| PRV-9 | Close the connection of the server before the full answer. Make sure that the browser gets an error. |
| PRV-10, PRV-11 | Close the forward and then open it again. Make sure that the preview closes and then has the same address. |
| PRV-38 | Get `/__mindhead/preview.js` from the preview. Make sure that the workspace server gets no request. |
| PRV-39 | Send `X-Frame-Options: DENY`. Show the page in the preview, then in a frame of another site, and compare. |
| PRV-37 | Set a cookie for another program on `localhost`. Open a preview. Read the request at the server and the cookies in the page. |
| PRV-12 | Put the page in a frame of another site. Make sure that the frame parent gets no message. |
| PRV-13 | Send messages from another web origin and from another frame. Make sure that the window ignores them. |
| PRV-14 | Send messages with too many items and too long values. Compare what the window keeps with the limits. |
| PRV-15 | Start a bridge request and leave the page. Look for an error. |
| PRV-16 | Make the page hang. Start a pick and cancel it. Make sure that the pick ends. |
| PRV-17 | Send a shortcut message with the focus outside the frame, then inside. |
| PRV-18 | Show a picture as the first page. Make sure that the window shows it through the forward after 2.5 seconds. |
| PRV-19 | Cause each kind of error. Look for each one in the list. |
| PRV-20 | Repeat one error 1000 times, then cause 301 different errors. Count the entries. |
| PRV-21 | Cause an error and leave the page immediately. Look for the error. |
| PRV-22, PRV-23 | Load a page with a frame from an open preview and one from another site. Cause errors in both. Look at the list and the web origin. |
| PRV-24, PRV-25 | Cause an error with the switch off, then on. Repeat with a busy agent and with a queued message. |
| PRV-26 | Point a source map to another web origin. Make sure that the script sends no request there. |
| PRV-27 | Throw an error in bundled code with a source map. Look for the original file and line. |
| PRV-28 | Report a file that is in the workspace and one that is not. Look for a link only for the first. |
| PRV-29, PRV-30 | Pick a button with the mouse, then with the keys. Make sure that the button gets no click and no key. |
| PRV-31 | Press Escape in a pick. Make sure that no element comes back. |
| PRV-32 | Pick one of several equal elements. Run the selector on the page and count the results. |
| PRV-33 | Give a page text with quote marks and code fences. Send a message and check the quoted blocks. |
| PRV-34 | Send a picture that is not a PNG, and PNG headers that claim too large a size. Look for refusal. |
| PRV-35 | Black out a part with a known color. Download the PNG and look for that color. |
| PRV-36 | Pick with the arrow keys and a screen reader. Make sure that it says the element after each key. |

## 7. Open items

### How to keep cookies of other sites out of a preview

PRV-37 gives the behavior. A person must select the method.
A workspace server frequently needs cookies of its own, for example for a sign-in of the app.
The page can also read cookies that are not `HttpOnly`, so a change in the preview proxy alone does not do PRV-37.

- Option A: give each preview its own host name, for example a name under `localhost`.
  The browser then keeps the cookies apart. Some browsers do not resolve such names.
- Option B: the preview proxy removes the `Cookie` header from each request.
  Apps with cookie sign-in then fail, and page code can still read cookies.
- Option C: the preview proxy passes only cookies that the workspace server set.
  It cannot see cookies that page code sets.

Recommendation: option A, with option C as a fallback for browsers that cannot resolve the names.

The same decision applies to a page that the window shows directly from the forward, as in PRV-18.
