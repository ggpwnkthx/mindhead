# Chat

Domain: Window
Identifier: CHT

## 1. Purpose

A person reads the conversation with an agent in the chat.
A conversation can be very long, and it can change at the time when a person reads it.
This specification tells you how the chat gets the conversation and how it keeps the place of the reader.

## 2. Scope

This specification includes:

- how the chat gets activity events and keeps them
- which rows the chat draws
- the scroll position
- how the chat goes to a hit.

It does not include these subjects:

- How the controller sends a message to an agent. Delivery includes it.
- How the window gets the state of workspaces. Client state includes it.
- The record of a harness as a source of the agent state. Agent status includes it.
- How the supervisor reads the record of a harness for the chat. No specification includes it.
- The text format of messages and steps. No specification includes it.
- The search and the Timeline view. Search includes them.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| conversation | The history that a harness keeps and can continue after a new start. |
| record of a harness | The files in which a harness writes its conversation. |
| activity event | One item of the record of an agent, with an identifier and a time. |
| Inbox | The list of items from agents that need a person, for example a question or a report. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. |
| cursor | The value that tells the server which changes the window has. |
| look | One request for the activity events that are new or changed. |
| catch up | To read event pages one after the other until no more changes come. |
| coverage | The value `full` if the record of the harness is in the event page, or `messages` if it is not. |
| row | One item that the chat draws. |
| end | The bottom of the conversation in the chat, with a tolerance of 48 pixels. |
| anchor | The activity event and the distance that the chat keeps at the same place in the view. |
| hit | The message that a search result or an address names. |
| workspace | The containers, the volumes and the network of one agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| turn | The work of an agent in response to one input. |
| terminal | The text interface that gives input to a program and shows its output. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| restore | The operation that makes the working tree and the index the same as in a checkpoint. |
| volume | A file system that the engine manages and keeps when a container stops. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| accessible name | The text that a screen reader speaks for a control. |

## 4. Concepts

### Activity events

The chat does not show the text of the terminal.
It shows a list of activity events that the server builds.

Each activity event has an identifier and a time.
The identifier sorts in the order of time.
The kind of an activity event is one of these:

- a message of the person, of Mindhead or of another agent
- text of the agent
- a tool call, for example a command or an edit, with its result
- the start or the end of a turn
- a question, an answer, a report or a request to publish a branch
- a note, a checkpoint, a restore, a publish, a task change
- a start, an exit or a sign-out of the agent.

A tool call has no result when it starts.
Later the same activity event, with the same identifier, gets its result.
Thus an event page can replace an activity event that the window has. It does not only add new ones.

The window keeps each activity event as an object in memory.
The chat draws the row again only if the object of its activity event changes.

### The record of a harness

Some harnesses write each step of a conversation into files in the home volume of the workspace.
The supervisor reads these files and gives the steps to the controller.
Claude Code, Codex, Pi and Copilot write a record that Mindhead can read.
For other harnesses, Mindhead has no record.

The controller also knows some messages itself.
Examples are the task prompt, the messages that it typed to the agent and the questions of the agent.

The coverage of an event page tells which case applies:

- With `full`, the record of the harness is part of the page.
- With `messages`, the page has only what the controller knows.

Reasons for `messages` are, for example, a stopped agent, a harness without a readable record or an error.
The record can be unreadable for a short time and readable again later.

One message can be in both sources, with slightly different times.
Without a comparison, the chat shows such a message two times.

### Event pages, cursor and look

The window asks the server for activity events with the method `activity.list`.
A request can ask for these:

- the newest activity events
- the changes after a cursor
- the activity events before a given one, which is older history.

A page has at most 100 activity events.
The flag `more` tells that the server has more than the page.
The cursor marks how far the changes go.

A record can get an event a moment after the time that the event has.
Thus a look starts a little before the cursor, to find such late events.

The window keeps the activity events that it has in memory.
If it was away for a long time, a catch up needs many pages.
The window can then take the newest page and start again from there.
If the new page does not join the old events, there is a gap that the reader cannot see.

### Rows and the drawn part

The chat shows activity events as rows.
A row is, for example, one message, one group of consecutive tool calls or one question with its answer.

A long conversation has thousands of rows.
A browser becomes slow when it draws them all.
The chat thus draws only the rows near the visible area.
It keeps empty space of an estimated height for the other rows.
When a row appears, the chat measures its real height, which changes the positions of the other rows.

A long message is folded: the chat shows its start and a control to show all of it.

### The anchor and the end

When new rows, older rows or new heights appear, the text moves if the chat keeps only the scroll position.

The anchor prevents this.
It names one activity event on the screen and its distance from the top of the view.
After each change, the chat sets the scroll position so that this event is at that distance again.

A reader at the end wants to see new rows.
The chat then has no anchor and follows the end.
A reader who scrolls up gets an anchor, and new rows do not move the text.

### A hit far back in history

A search result or an address can name one message by its time and its words.
The message can be older than all the activity events in memory.

The window then reads older pages, one after the other, until it reaches the time of the message.
It reads at most 10 pages for one request, and then the person decides about more.
The two sources of a message can differ in time, so the window reads back to 2 minutes before that time.

The window cannot always show the message.
The record can be unreadable, or the event can have only the start of a very long text.
An activity event has a maximum of 12000 characters of text.

## 5. Requirements

### Get and keep the conversation

- **CHT-1** For a new conversation, the window must first ask for the newest 100 activity events.
- **CHT-2** If a look is in progress, the window must not start a second look.
- **CHT-3** If the agent works or starts, the chat must do a look every 1.5 seconds.
- **CHT-4** If the agent does not work or start, the chat must do a look every 6 seconds.
- **CHT-5** If the browser page is not visible, the chat must not read the conversation.
- **CHT-6** If the agent state, its Inbox items or its message queue change, the chat must do a look immediately.
- **CHT-7** To catch up, the window must first ask for changes from 5 seconds before its cursor.
- **CHT-8** If an activity event did not change, the window must keep the same object for it.
- **CHT-9** If more than 60 seconds passed after the last look, the window must ask for the newest event page.
- **CHT-10** If a catch up needs more than 10 event pages, the window must ask for the newest event page.
- **CHT-11** If the server says `more` but the cursor does not advance, the window must not ask for more pages.
- **CHT-12** If the newest event page does not join the events in memory, the window must replace them.
- **CHT-13** If the record of the harness is unreadable for a time, the window must keep its activity events.
- **CHT-14** If the coverage changes from `messages` to `full`, the window must get the newest event page again.
- **CHT-15** The window must ask for older activity events only from before the oldest activity event that it has.
- **CHT-16** If the window has more than 6000 events and the reader is at the end, it must keep the newest 3000.
- **CHT-17** If two sources record one message less than 2 minutes apart, the window must show it one time.

CHT-2 has priority over CHT-6. If a look is in progress, the look of CHT-6 starts when that look ends.

### The rows

- **CHT-18** The chat must draw only the rows that are near the visible area.
- **CHT-19** When the reader is less than 900 pixels from the top, the chat must ask for older activity events.
- **CHT-20** If the chat cannot read older activity events, it must show the error with a "Try again" control.
- **CHT-21** For the last six agents that a person opened, the chat must restore the anchor and unfolded rows.

### The scroll position

- **CHT-22** If the reader is at the end, the chat must stay at the end when new rows arrive.
- **CHT-23** If the reader is not at the end, the chat must keep the anchor at the same place.
- **CHT-24** When older rows arrive above the anchor, the chat must keep the anchor at the same place.
- **CHT-25** If the reader is not at the end, the chat must show the "Jump to newest" control.

### Go to a hit

- **CHT-26** For a hit, the window must read back to 2 minutes before its time.
- **CHT-27** For each request to find a hit, the window must read at most 10 older event pages.
- **CHT-28** If 10 event pages do not reach the hit, the chat must show these controls:

  - "Keep looking in older messages"
  - "Stop looking".
- **CHT-29** If the chat cannot show the hit, it must show the reason.
- **CHT-30** When the chat finds the hit, it must scroll to the hit and mark its words.
- **CHT-31** The chat must remove the mark of the hit after 3 seconds.
- **CHT-32** The chat must give the keyboard focus to the hit and name it from its words.
- **CHT-33** If the person moved the focus or typed after the search started, the chat must not take focus.
- **CHT-34** If a hit is in a long folded message, the chat must show the full message.

## 6. Verification

Use a test server that answers `activity.list` with known activity events. Record each request.

| Requirement | Procedure |
| --- | --- |
| CHT-1 | Open a new conversation. Make sure that the first request asks for the newest 100 activity events. |
| CHT-2 | Delay an answer. Cause another look. Make sure that the window sends no second request before the answer. |
| CHT-3, CHT-4 | Set the agent to busy, then to idle. Measure the time between looks in each state. |
| CHT-5 | Hide the browser page. Make sure that no request goes out. |
| CHT-6 | Change the agent state, add an Inbox item and add a queued message. Look for a request after each change. Repeat during a look that has no answer. Make sure that the request comes when that look ends. |
| CHT-7 | Catch up after a cursor. Make sure that the first request starts 5 seconds before the cursor. |
| CHT-8 | Send the same activity event two times. Compare the two objects in the window. |
| CHT-9 | Wait 61 seconds between looks, with a test clock. Look for a request for the newest page. |
| CHT-10 | Make the server answer `more` for 10 pages in sequence. Look for a request for the newest page. |
| CHT-11 | Answer `more` with a cursor that does not advance. Make sure that the requests stop. |
| CHT-12 | Give a newest page that does not overlap the events in memory. Make sure that the old events are gone. |
| CHT-13 | Give `full`, then `messages` with an error as the reason. Make sure that the steps stay on screen. |
| CHT-14 | Give `messages`, then `full`. Look for a new request for the newest page. |
| CHT-15 | Scroll up. Make sure that the request names the oldest event in memory. |
| CHT-16 | Load more than 6000 events with the reader at the end. Count the events in memory. Repeat with the reader in old history. |
| CHT-17 | Give the same message from the two sources, 1 minute apart. Count the rows with it. |
| CHT-18 | Load a long conversation. Count the rows in the page. |
| CHT-19 | Scroll to less than 900 pixels from the top. Look for a request for older events. |
| CHT-20 | Make the request for older events fail. Look for the error and the "Try again" control. |
| CHT-21 | Unfold a row and scroll up. Open five other agents, then the first one again. Compare the view. |
| CHT-22 | Stay at the end in a real browser. Add rows. Make sure that the view shows the last one. |
| CHT-23, CHT-24 | Scroll up in a real browser. Add new rows, then older rows. Make sure that the text on screen does not move. |
| CHT-25 | Scroll up and look for the "Jump to newest" control. Go to the end and make sure that it is gone. |
| CHT-26, CHT-27 | Open an address for an old message. Count the older pages that the window reads and look at their times. |
| CHT-28 | Put the hit more than 10 pages back. Look for the two controls. |
| CHT-29 | Open an address for a message that the window cannot get. Look for the reason. |
| CHT-30, CHT-31 | Open an address for a message. Look for the marked words, and for no mark of the message after 3 seconds. |
| CHT-32 | Open an address and read the focus and its accessible name. |
| CHT-33 | Delay the search and type in the composer. Make sure that the focus stays there. |
| CHT-34 | Open an address for words near the end of a long message. Look for the full message. |
