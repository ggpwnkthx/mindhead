# Accessibility

Domain: Quality
Identifier: ACC

## 1. Purpose

Some persons use the window with a keyboard only, with a screen reader, with large text or without a difference between colors.
Each of them must be able to do the same work with agents as all other persons.
This specification gives the rules for all pages of the window, and the tests that show that the pages obey them.

## 2. Scope

This specification includes:

- the accessibility target of the window
- the use of each function with the keyboard, and the position of the focus
- the names and roles that the window gives to a screen reader
- status without color, contrast, text size and motion
- the messages that a screen reader speaks without a command
- the terminal view for a screen reader
- tables on a narrow screen
- the tests of accessibility.

This specification does not include:

- the pages, their addresses and their layout at each width. Refer to NAV-7 and NAV-39 of Navigation.
- the words and the signs for states. Refer to CLS-41 to CLS-47 and CLS-50 to CLS-53 of Client state.
- the focus after the chat finds a hit. Refer to CHT-32 and CHT-33 of Chat.
- the selection of an element of the preview with the arrow keys. Refer to PRV-36 of Preview.
- the machines, the browsers and the start of the screen reader suite. Refer to TST-23 to TST-27 of Tests.
- the accessibility of the page that an agent builds. The project of the person decides it.
- the output of the CLI. Refer to CLI-41 to CLI-45, CLI-51 and CLI-52 of Command line.
- the language of the window. Refer to CLS-56 of Client state and PRD-40 of Product definition.

## 3. Terms

| Term | Definition |
| --- | --- |
| window | The Mindhead user interface in a browser tab. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| conversation | The history that a harness keeps and can continue after a new start. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| state connection | The connection that carries state from the server to a window. |
| page frame | An HTML frame in the page that the preview shows. |
| CLI | The `mindhead` command on the machine of the person. |
| terminal | The text interface that gives input to a program and shows its output. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| turn | The work of an agent in response to one input. |
| Inbox | The part of the window with the needs list and the finished list. |
| needs list | The list of items that need action from the person. |
| preview | The part of the window that shows a port of a workspace. |
| hit | The message that a search result or an address names. |
| demo mode | The mode that uses sample data for the product. |
| transcript | The file that records what the screen reader said. |
| screen reader suite | The set of tests that operate the window with a real screen reader. |
| browser test | A test that uses a real browser. |
| row | One item that the chat draws. |
| page | The full contents of the window at one page address. |
| note | A text of a person about one line of a diff, which goes to the agent. |
| view | A part of the page of an agent or a project that a person selects, for example the chat. |
| board view | The page that shows the tasks and agents of a project as cards in columns. |
| task graph | The picture of the tasks of a project with their dependencies. |
| diff | The list of lines that are different between two versions of the files. |
| screen reader | A program that speaks the contents of the screen or sends them to a braille display. |
| accessibility target | The version and the level of WCAG that the window must obey. |
| WCAG | Web Content Accessibility Guidelines. It is a standard with testable criteria. |
| focus | The position in the window that gets the next key. |
| accessible name | The text that a screen reader speaks for a control. |
| role | The type of an element that a screen reader speaks, for example "button" or "table". |
| live region | A part of the page whose new text a screen reader speaks without a command. |
| announcement | A text that the window puts into a live region. |
| dialog | A part that opens in front of the page and holds the focus until it closes. |
| shortcut | A key or a set of keys that starts a function from each position. |
| text copy | The lines of the terminal screen as usual text, which a screen reader can read. |
| CSS pixel | The unit of length of the browser. Its size on the screen changes with the zoom. |
| error message | The text that tells a person about an operation that failed. |

## 4. Concepts

### 4.1 The accessibility target

WCAG has three levels: A, AA and AAA. Each level contains the levels before it.
A criterion of WCAG says what a page must do, for example the minimum contrast between text and its background.
The accessibility target of the window is WCAG 2.2, level AA. It contains level A.
It also contains level AA of WCAG 2.1, except one criterion that is not in use any more.
The requirements of this specification apply these criteria to the parts of Mindhead that WCAG does not name, for example a terminal.

### 4.2 The keyboard

The Tab key moves the focus from one control to the next one.
In a long table, one Tab stop for each control needs hundreds of key presses.
Thus a table, a tree or a list of tabs has one Tab stop, and the arrow keys move in it.

The terminal needs the Tab key and most other keys for its program.
A person who goes into the terminal with the keyboard cannot leave it with Tab.
A known shortcut must lead out, and the person must hear of it at the entrance. The shortcut is `Ctrl+Shift+;`, or `⌘;` on a Mac.

A page in the preview is in a page frame. The browser gives all keys to this page when it has the focus.
The usual Tab key leads out of it at the end of the page.

A person can also move cards on the board view, lines of a diff and parts of an image with a pointer.
Each of these functions needs a second method, for example a menu or the arrow keys.

### 4.3 The focus

If the focused control disappears, the browser puts the focus at the start of the page.
A person with a keyboard then starts again from the top, and a screen reader says nothing.
In Mindhead, this can occur without an action of the person, because the state changes all the time.
An example is an Inbox entry that a different client answered.

### 4.4 Names, roles and status

A sign without text tells nothing to a screen reader.
A button "Remove" that is in each row of a table tells the action but not the agent.

Mindhead shows much status with color: the state of an agent, the added lines of a diff, the results of tests.
Approximately 1 of 12 men cannot see the difference between red and green.
A word or a shape gives the same information to all persons.

### 4.5 Announcements

A screen reader speaks the text of a live region when the text changes.
There are two types. A polite region waits until the screen reader stops. An assertive region interrupts it.

Agents write continuously. If the chat, the terminal and each timer are live regions, the screen reader never stops.
If nothing is a live region, the person does not know that an action failed.
Thus the window decides what it speaks and joins what occurs at the same time.

Table 1. The announcements of the window

| Occurrence | Type | Text |
| --- | --- | --- |
| A failed action | Assertive | The cause and the next step |
| Loss of the state connection | Assertive | One text at the loss |
| Recovery of the state connection | Polite | One text at the recovery |
| A new entry of the needs list | Polite | The agent and the type of the entry |
| The result of an action of the person | Polite | The result |
| Loss of the input of the terminal with the focus | Polite | One text at the loss |
| The results of a search or a filter | Polite | The number of results |
| The end of a turn in the open conversation | Polite | The agent, and that it completed its turn |

A message that disappears after some seconds is not sufficient for an error.
A person who reads slowly, or who enlarges the screen, does not see it in time.

### 4.6 The terminal

A terminal is a grid of characters. The program can change each position at each time.
The terminal view draws this grid as an image, because that is fast. A screen reader finds no text in an image.
Thus a person with a screen reader gets no information from the terminal, although the sign-in of a harness is there.

A text copy solves this. It is a list of lines that the window makes from the terminal screen.
The text copy is always there, and only a screen reader finds it.
A person who needs a setting to read the terminal cannot find that setting without help.
The person reads it with the usual commands of the screen reader.
New output is a problem of its own. A program with a progress bar changes a line many times in one second.
The window can wait until the output stops and then speak only the last lines.

The chat shows the same conversation in a form that is easier to read.
But the chat does not have each prompt of a harness, thus it does not replace the terminal.

### 4.7 Text, contrast and motion

A person can enlarge the text in the browser, with the zoom or with a text size setting.
If a height is fixed, large text is cut. If the page does not wrap, the person must scroll in two directions for each line.
A table, a diff, code, a terminal and an image are necessarily wide. All other parts can wrap.
WCAG gives no minimum size for text, but small text is difficult to read for many persons.
The window thus has a smallest text size and a text size setting of its own.
This setting is a view preference, which the browser keeps.

Contrast is a ratio between 1:1 and 21:1.
WCAG level AA needs 4.5:1 for usual text and 3:1 for large text, for signs and for the edges of controls.
A dark and a light theme need a separate examination, because the colors are different.
Some systems replace all colors with a small set that the person selected. Information that is only in a background color then disappears.

Some persons become ill from motion on the screen. The operating system has a setting for reduced motion, and the browser gives it to the page.

### 4.8 Tables on a narrow screen

A table with ten columns does not fit on a phone. The window then shows each row as a card.
A screen reader can lose the table with this change: the names of the columns are absent, and a person cannot know what "3" means.
Each value on the card thus needs its name.

### 4.9 The tests

A program can find some faults: an absent name, a wrong role, a low contrast.
It finds only a part of them. It cannot tell if a name is useful or if the sequence of the focus makes sense.
The screen reader suite operates the window with a real screen reader and records what it says.
A person who uses a screen reader each day finds the other faults.
This person examines the window one time in each year. A member of the project does the same tasks before each release.

## 5. Requirements

### The target

- **ACC-1** Each page of the window must obey each criterion of level A and level AA of WCAG 2.2.

### The keyboard

- **ACC-2** The window must let a person use each function with the keyboard only.
- **ACC-3** For each function that needs a drag, the window must also have a control without a drag.
- **ACC-4** In a table, a tree and a set of tabs, the arrow keys must move the focus between the items.
- **ACC-5** From each position, the window must let the person move the focus away with the keyboard.
- **ACC-6** When the terminal gets the focus, the window must tell a screen reader the shortcut that leads out of it.
- **ACC-7** Each page must have a control that moves the focus past the navigation to the contents.
- **ACC-8** The window must show a list of all shortcuts and must let the person switch off each one.
- **ACC-9** A shortcut with one character key must operate only when the focus is on the part that it controls.
- **ACC-10** The window must not use a shortcut when the person types text in a field with the same keys.

### The focus

- **ACC-11** The window must show a visible sign with a contrast of at least 3:1 at the focus.
- **ACC-12** A fixed bar or a message must not cover the element that has the focus.
- **ACC-13** The focus must move through a page in the sequence in which a person reads it.
- **ACC-14** When the person opens a different page, the window must move the focus to the heading of that page.
- **ACC-15** When a dialog opens, the window must move the focus into it and hold the focus there.
- **ACC-16** When a dialog closes, the window must move the focus to the control that opened it.
- **ACC-17** If the element with the focus disappears, the window must move the focus to the nearest element that stays.
- **ACC-18** An update of the state must not move the focus from an element that stays on the page.

### Names, roles and status

- **ACC-19** Each control must have an accessible name that tells its function.
- **ACC-20** If a control is in each row of a list, its accessible name must include the name of the item.
- **ACC-21** Each control must give its role and its state to a screen reader, for example "selected" or "expanded".
- **ACC-22** Each page must have a title, one main heading and named regions for the navigation and the contents.
- **ACC-23** The window must show each status with a word or a shape, and not with color only.
- **ACC-24** In a diff, each added line and each deleted line must have a sign, and a word for screen readers.
- **ACC-25** For each chart and the task graph, the window must give the same information as text.
- **ACC-26** The window must name the field in an error message and connect the two for a screen reader.

### Announcements

- **ACC-27** Without a command from the person, the window must make the announcements of table 1 and no others.
- **ACC-28** If several entries arrive in 5 seconds, the window must make one announcement with their number.
- **ACC-29** The window must not announce timers, the text of the chat or, with ACC-34 off, terminal output.
- **ACC-30** The message of an error must stay on the screen until the person closes it or the cause ends.
- **ACC-31** The window must let the person switch off the announcements for new entries and for the end of a turn.

### The terminal

- **ACC-32** The terminal view must have a text copy with each line of the terminal screen and of its history.
- **ACC-33** When the terminal output stops for 1 second, the text copy must be the same as the terminal screen.
- **ACC-51** The terminal view must have the text copy without a setting and without a command of the person.
- **ACC-52** The text copy must not be visible on the screen.
- **ACC-34** The terminal view must have a control that speaks new output, which is off until the person switches it on.
- **ACC-35** With this control on, one announcement must contain at most the last 10 lines of the new output.
- **ACC-36** The terminal view must tell a screen reader when input is not available.

The terminal limit of PRF-14 of Performance and the limits of CLS-39 of Client state also apply with the text copy.

### Text, contrast, motion and touch

- **ACC-37** At a zoom of 200 %, the window must show all text and controls without a cut or an overlap.
- **ACC-38** At a width of 320 CSS pixels, the page must not scroll sideways, but its necessarily wide parts can.
- **ACC-53** At the usual text size of the browser, the window must show no text smaller than 12 CSS pixels.
- **ACC-54** The window must change all its text sizes together with the text size of the browser.
- **ACC-55** The window must have a text size setting from 100 % to 200 %, in steps of 10 %.
- **ACC-39** In each theme, usual text must have a contrast of at least 4.5:1.
- **ACC-40** In each theme, large text, signs and the edges of controls must have a contrast of at least 3:1.
- **ACC-41** If the system replaces the colors, the window must still show the focus, the selection and each status.
- **ACC-42** If the system asks for reduced motion, the window must show no movement except progress that has no text.
- **ACC-43** Each control must have an area of at least 24 by 24 CSS pixels, or the same space around it.
- **ACC-44** The window must show each control that appears under a pointer also at the focus and on a touch screen.

### Tables on a narrow screen

- **ACC-45** If the window shows a row as a card, each value on the card must have its column name.
- **ACC-46** If a narrow screen hides a value of a row, the card must have a control that shows it.

### Tests

- **ACC-47** A browser test must examine each page in each theme with an automatic accessibility checker.
- **ACC-48** A browser test must do each task of table 2 with the keyboard only.
- **ACC-49** The screen reader suite must do each task of table 2.
- **ACC-50** Before each release, a person must do the tasks of table 2 with a screen reader and record the result.
- **ACC-56** One time in each year, a daily user of a screen reader must do the tasks of table 2.
- **ACC-57** The project must record the result, the date and the screen reader of the examination of ACC-56.

A member of the project can do the examination of ACC-50.
TST-54, TST-56 and TST-57 of Tests tell when the screen reader suite starts and when its result stops a release.

## 6. Verification

Table 2. The tasks for the tests

| Task | Steps |
| --- | --- |
| Sign in | Use a sign-in link, and use a code that the server refuses. |
| Start an agent | Fill the fields, cause an error in one field, correct it and start the agent. |
| Answer | Go to the Inbox, read a question and answer it. |
| Read | Open an agent, read its last message and select a view. |
| Terminal | Read the terminal screen, type a line and leave the terminal. |
| Review | Read a diff, write a note and send it. |
| Edit | Open a file, change it and save it. |
| Search | Find a word and open its hit. |
| Remove | Start a removal, read what it deletes and stop it. |

Do the procedures in demo mode, in the browsers that Tests names.

| Requirement | Procedure |
| --- | --- |
| ACC-1 | Compare each page with each criterion of level A and level AA of WCAG 2.2. Record the result for each criterion. |
| ACC-2 | List the functions of each page. Disconnect the pointer and use each one. |
| ACC-3 | Move a card, select lines, change the width of a part and mark an image without a drag. |
| ACC-4 | Go into a table, a tree and a set of tabs. Press the arrow keys and count the Tab stops. |
| ACC-5 | Put the focus into the terminal, the editor, the preview and a dialog. Leave each one with the keyboard. |
| ACC-6 | Go into the terminal with a screen reader. Look for the shortcut in the transcript. |
| ACC-7 | Open each page, press Tab one time and use the control. Compare the focus with the start of the contents. |
| ACC-8 | Compare the list with the shortcuts that operate. Switch one off and press its keys. |
| ACC-9, ACC-10 | Press each shortcut in a text field, in the terminal and on the page. Look for functions that start incorrectly. |
| ACC-11, ACC-12 | Move the focus through each page at 320 and 1440 pixels. Measure the contrast of the sign and look for covered elements. |
| ACC-13 | Move the focus through each page. Compare the sequence with the text of the page. |
| ACC-14 | Open each page from the navigation. Read the element that has the focus. |
| ACC-15, ACC-16 | Open each dialog, press Tab until the first control returns, and close it. Read the focus each time. |
| ACC-17 | Put the focus on an entry and answer it in a different window. Read the focus. Repeat with a row and a card. |
| ACC-18 | Put the focus on a row and send 100 updates of other rows and of the same row. Read the focus. |
| ACC-19, ACC-20, ACC-21 | List the names, roles and states of all controls of a page with a program. Let a person read the list without the page. |
| ACC-22 | Read the title, the headings and the regions of each page. |
| ACC-23, ACC-24 | Show each status and a diff without color. Name each status and each type of line. Repeat with a screen reader. |
| ACC-25 | Compare the text of each chart and of the task graph with its data. |
| ACC-26 | Submit an incorrect value. Go to the field with a screen reader. Look for the error in the transcript. |
| ACC-27 | Cause each occurrence of table 1. Compare the texts and types. Then let agents work for 5 minutes and look for other announcements. |
| ACC-28 | Send eight new entries in 5 seconds. Count the announcements. |
| ACC-29 | Let an agent write to the chat and the terminal for 1 minute. Make sure that the screen reader says nothing. |
| ACC-30 | Cause an error and wait for 2 minutes. Look for the message. |
| ACC-31 | Switch off each of the two announcements and cause the occurrence. |
| ACC-32, ACC-33 | Print 500 numbered lines. After 1 second, compare the text copy with the terminal screen and its history. |
| ACC-34, ACC-35 | Print 100 lines with the control off, then on. Count the lines in the transcript. |
| ACC-51, ACC-52 | Open the terminal view with a new browser profile. Read the text copy with a screen reader. Compare the pictures of the screen with and without the text copy. |
| ACC-36 | Disconnect the terminal when it has the focus. Look for the text in the transcript. |
| ACC-37 | Set the zoom to 200 % at a width of 1280 pixels. Open each page and look for text that is cut. |
| ACC-38 | Set the width to 320 CSS pixels. Measure the width of each page and of each part that scrolls. |
| ACC-53 | Measure the size of each text on each page with a program, at the usual text size of the browser. |
| ACC-54, ACC-55 | Set the browser text size to 200 %, then the setting of the window to 200 %. Compare each text size with the size before. Look for text that is cut. |
| ACC-39, ACC-40 | Measure the contrast of each color pair on each page, in each theme. |
| ACC-41 | Switch on the forced colors of the browser. Look for the focus, the selection and each status. |
| ACC-42 | Switch on reduced motion. Open each page and record the movements. |
| ACC-43 | Measure each control and the space around it with a program. |
| ACC-44 | Find the controls that appear under a pointer. Look for each one at the focus and on a touch screen. |
| ACC-45, ACC-46 | Open each table at a width of 320 CSS pixels. Compare the names and values of one card with its row. |
| ACC-47 | Remove the name of one control and decrease one contrast. Make sure that the test fails for each fault. |
| ACC-48, ACC-49 | Start the tests. Compare the tasks that they do with table 2. |
| ACC-50 | Read the record of the last release. Look for each task, the screen reader, the browser and the person. |
| ACC-56, ACC-57 | Read the newest record. Make sure that it is less than one year old. Make sure that it has each task, the date and the screen reader. |
