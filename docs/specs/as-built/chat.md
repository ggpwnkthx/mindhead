# The chat view

Group: As-built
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

It does not include:

- how the controller reads the record of a harness
- how the controller sends a message to an agent. Refer to `as-built/delivery.md`.
- the text format of messages and steps
- the search itself and the Timeline view.

No specification includes the record of a harness, the text format, the search or the Timeline view.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| conversation | The history that a harness keeps and can continue after a new start. |
| activity event | One item of the record of an agent, with an identifier and a time. |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. |
| cursor | The value that tells the server which changes the window has. |
| look | One request for the activity events that are new or changed. |
| catch up | To read event pages one after the other until no more changes come. |
| coverage | The value `full` if the record of the harness is in the event page, or `messages` if it is not. |
| row | One item that the chat draws. |
| end | The bottom of the conversation in the chat, with a tolerance of 48 pixels. |
| anchor | The activity event and the distance that the chat keeps at the same place in the view. |
| hit | The message that a search result or an address names. |

## 4. Requirements

### Get and keep the conversation

- **CHT-1** For a new conversation, the window must first ask for the newest 100 activity events.
- **CHT-2** If a look is in progress, the window must not start a second look.
- **CHT-3** If the agent works or starts, the chat must do a look every 1.5 seconds.
- **CHT-4** If the agent does not work or start, the chat must do a look every 6 seconds.
- **CHT-5** If the browser page is not visible, the chat must not read the conversation.
- **CHT-6** If the state of the agent or its inbox changes, the chat must do a look immediately.
- **CHT-7** To catch up, the window must first ask for changes from 5 seconds before its cursor.
- **CHT-8** If an activity event did not change, the window must keep the same object for it.
- **CHT-9** If more than 60 seconds passed after the last look, the window must ask for the newest event page.
- **CHT-10** If more than 10 event pages are necessary to catch up, the window must ask for the newest event page.
- **CHT-11** If the server says `more` but the cursor does not advance, the window must not ask for more event pages.
- **CHT-12** If the newest event page does not join the activity events in memory, the window must replace them.
- **CHT-13** If the window cannot get the `full` record for a time, it must keep its activity events.
- **CHT-14** If the coverage changes from `messages` to `full`, the window must get the newest event page again.
- **CHT-15** The window must ask for older activity events only from before the oldest activity event that it has.
- **CHT-16** If more than 6000 activity events are in memory and nobody reads old history, the window must keep only the newest 3000.
- **CHT-17** If two sources record one message less than 2 minutes apart, the window must show it one time.

### The rows

- **CHT-18** The chat must draw only the rows that are near the visible area.
- **CHT-19** When the reader is less than 900 pixels from the top, the chat must ask for older activity events.
- **CHT-20** If the chat cannot read older activity events, it must show the error with a "Try again" control.
- **CHT-21** For the last six agents that a person opened, the chat must restore the anchor and open items.

### The scroll position

- **CHT-22** If the reader is at the end, the chat must stay at the end when new rows arrive.
- **CHT-23** If the reader is not at the end, the chat must keep the anchor at the same place.
- **CHT-24** When older rows arrive above the anchor, the chat must keep the anchor at the same place.
- **CHT-25** If the reader is not at the end, the chat must show the "Jump to newest" control.

### Go to a hit

- **CHT-26** For a hit, the window must read back to 2 minutes before its time.
- **CHT-27** The window must read at most 10 older event pages for each request to find a hit.
- **CHT-28** If 10 event pages do not reach the hit, the chat must show "Keep looking" and "Stop looking" controls.
- **CHT-29** If the chat cannot show the hit, it must show the reason.
- **CHT-30** When the chat finds the hit, it must scroll to the hit and mark its words.
- **CHT-31** The chat must remove the mark of the hit after 3 seconds.
- **CHT-32** The chat must give the keyboard focus to the hit and give it a name from its words.
- **CHT-33** If the person moved the focus or typed after the search started, the chat must not take the focus.
- **CHT-34** If a hit is in a long folded message, the chat must show the full message.

## 5. Verification

| Requirement | Test |
| --- | --- |
| CHT-1 | `tests/unit/chat.test.ts:224` |
| CHT-2 | No test |
| CHT-3 | No test |
| CHT-4 | No test |
| CHT-5 | No test |
| CHT-6 | No test |
| CHT-7 | `tests/unit/chat.test.ts:239` |
| CHT-8 | `tests/unit/chat.test.ts:239` |
| CHT-9 | `tests/unit/chat.test.ts:255` |
| CHT-10 | No test |
| CHT-11 | `tests/unit/chat.test.ts:288` |
| CHT-12 | `tests/unit/chat.test.ts:255` |
| CHT-13 | `tests/unit/chat.test.ts:269`, `tests/unit/chat.test.ts:299` |
| CHT-14 | `tests/unit/chat.test.ts:269` |
| CHT-15 | `tests/unit/chat.test.ts:224` |
| CHT-16 | No test |
| CHT-17 | `tests/unit/chat.test.ts:129` |
| CHT-18 | `tests/unit/chat.test.ts:184`, `tests/unit/chat-web.test.tsx:207` |
| CHT-19 | `tests/unit/chat.test.ts:197` |
| CHT-20 | No test |
| CHT-21 | No test |
| CHT-22 | No test. `tests/unit/chat.test.ts:184` is a test of the calculation only. |
| CHT-23 | `tests/unit/chat.test.ts:197` |
| CHT-24 | `tests/unit/chat.test.ts:197` |
| CHT-25 | No test |
| CHT-26 | `tests/unit/chat-web.test.tsx:272` |
| CHT-27 | `tests/unit/chat.test.ts:315` |
| CHT-28 | `tests/unit/chat-web.test.tsx:261` |
| CHT-29 | `tests/unit/chat-web.test.tsx:352` |
| CHT-30 | `tests/unit/chat-web.test.tsx:272` |
| CHT-31 | `tests/unit/chat-web.test.tsx:272` |
| CHT-32 | `tests/unit/chat-web.test.tsx:289` |
| CHT-33 | `tests/unit/chat-web.test.tsx:299`, `tests/unit/chat-web.test.tsx:316`, `tests/unit/chat-web.test.tsx:329` |
| CHT-34 | `tests/unit/chat-web.test.tsx:345` |

## 6. Sources

| Requirement | Source |
| --- | --- |
| CHT-1 | `src/web/views/chat/conversation.ts:99` |
| CHT-2 | `src/web/views/chat/conversation.ts:70` |
| CHT-3 | `src/web/views/chat.tsx:25`, `src/web/views/chat.tsx:110` |
| CHT-4 | `src/web/views/chat.tsx:26`, `src/web/views/chat.tsx:110` |
| CHT-5 | `src/web/views/kit.ts:65` |
| CHT-6 | `src/web/views/chat.tsx:114` |
| CHT-7 | `src/web/views/chat/conversation.ts:34` |
| CHT-8 | `src/web/views/chat/conversation.ts:144` |
| CHT-9 | `src/web/views/chat/conversation.ts:75` |
| CHT-10 | `src/web/views/chat/conversation.ts:79` |
| CHT-11 | `src/web/views/chat/conversation.ts:90` |
| CHT-12 | `src/web/views/chat/conversation.ts:105` |
| CHT-13 | `src/web/views/chat/conversation.ts:84`, `src/shared/activity.ts:63` |
| CHT-14 | `src/web/views/chat/conversation.ts:82` |
| CHT-15 | `src/web/views/chat/conversation.ts:114` |
| CHT-16 | `src/web/views/chat/conversation.ts:95`, `src/web/views/chat/conversation.ts:153` |
| CHT-17 | `src/web/views/chat/turns.ts:45` |
| CHT-18 | `src/web/views/chat/scroll.ts:48`, `src/web/views/chat.tsx:272` |
| CHT-19 | `src/web/views/chat/scroll.ts:73`, `src/web/views/chat.tsx:164` |
| CHT-20 | `src/web/views/chat.tsx:270` |
| CHT-21 | `src/web/views/chat/conversation.ts:55`, `src/web/views/chat/conversation.ts:162` |
| CHT-22 | `src/web/views/chat.tsx:184`, `src/web/views/chat.tsx:240` |
| CHT-23 | `src/web/views/chat.tsx:178`, `src/web/views/chat.tsx:251` |
| CHT-24 | `src/web/views/chat/scroll.ts:61` |
| CHT-25 | `src/web/views/chat.tsx:277` |
| CHT-26 | `src/web/views/chat.tsx:84`, `src/web/views/chat/found.ts:16` |
| CHT-27 | `src/web/views/chat/conversation.ts:129` |
| CHT-28 | `src/web/views/chat.tsx:86`, `src/web/views/chat.tsx:127` |
| CHT-29 | `src/web/views/chat.tsx:35`, `src/web/views/chat.tsx:90` |
| CHT-30 | `src/web/views/chat.tsx:208` |
| CHT-31 | `src/web/views/chat.tsx:29`, `src/web/views/chat.tsx:191` |
| CHT-32 | `src/web/views/chat.tsx:200`, `src/web/views/chat.tsx:217` |
| CHT-33 | `src/web/views/chat.tsx:55` |
| CHT-34 | `src/web/views/chat/rows.tsx:85` |

## 7. Open items

1. No test shows the scroll behavior of the chat in a browser, for CHT-22 and CHT-25.
   The unit tests use a page without layout.
   A person must decide if a browser test is necessary.
