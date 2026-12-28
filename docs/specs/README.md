# Specifications

These specifications use ASD-STE100 Simplified Technical English.

There are two groups:

- `as-built/` tells you the behavior that Mindhead has now and that must stay.
  Each requirement in this group agrees with the code and gives the source location.
- `target/` tells you the behavior that Mindhead must have after a new implementation.
  The idea stays. The implementation changes.

An as-built requirement stays in force unless a target requirement replaces it.
If a target requirement replaces an as-built requirement, the target requirement applies.
The target specification must name each as-built requirement that it replaces, in its Scope section.

## Specifications in this folder

The [glossary](glossary.md) gives one definition for each technical name in these files.

| File | Group | Subject |
| --- | --- | --- |
| `as-built/isolation.md` | As-built | Workspace containers and the audit |
| `as-built/nested-engine.md` | As-built | The container engine of a workspace |
| `as-built/egress.md` | As-built | Network access from a workspace |
| `as-built/transport.md` | As-built | Commands to an engine and the frame protocol |
| `as-built/components.md` | As-built | The controller, the supervisor and the window |
| `as-built/delivery.md` | As-built | Delivery of text to an agent |
| `as-built/logins.md` | As-built | Accounts, keys and renewal |
| `as-built/testing.md` | As-built | The tests and the status page |
| `as-built/chat.md` | As-built | The chat view |
| `as-built/preview.md` | As-built | The preview and its bridge |
| `target/engine-results.md` | Target | Results of engine commands |
| `target/lifecycle.md` | Target | The states of a workspace |
| `target/store.md` | Target | The store and the owner of a workspace |
| `target/snapshot.md` | Target | The snapshot before removal |
| `target/supervision.md` | Target | How the orchestrator monitors tasks |
| `target/orchestrator-guide.md` | Target | The instructions for the orchestrator |
| `target/client-state.md` | Target | State in the window and the connection |
| `glossary.md` | All | The technical names and their definitions |
| `open-items.md` | All | The contradictions, the subjects without a specification and the open items |

## Structure of a specification

Each file has these sections, in this sequence:

```markdown
# <Subject>

Group: As-built | Target
Identifier: <PREFIX>

## 1. Purpose
## 2. Scope
## 3. Terms
## 4. Requirements
## 5. Verification
## 6. Sources            (as-built only)
## 6. Present behavior   (target only)
## 7. Open items         (only if there are some)
```

- **Purpose**: two or three sentences. Tell the reader why the subject is necessary.
- **Scope**: what the specification includes and what it does not include.
  Refer to the other specification for each subject that is not included.
  Give its path from this folder, for example `as-built/egress.md`.
  If no specification includes the subject, write this.
- **Terms**: each technical name that the file uses, with one definition.
  Use the same technical name for the same thing in all files.
  Copy the definition from `glossary.md` without a change. Add a new technical name there first.
  Use the names that the code and the other documents in `docs/` use.
- **Requirements**: numbered statements. See below.
- **Verification**: for each requirement, the test or the procedure that shows compliance.
  For as-built files, give the test file and line. If there is no test, write "No test".
- **Sources** (as-built): for each requirement, the source file and line that has the behavior.
- **Present behavior** (target): a short description of what the code does now and
  why that is not sufficient, with source file and line.
  The requirements must not refer to the present implementation.
- **Open items**: decisions that a person must make. Do not put a decision into a requirement
  if the person did not make it.

## Requirements

- Give each requirement an identifier: `<PREFIX>-<number>`, for example `ISO-7`.
  The `Identifier` line of the file gives the prefix. Do not change the number of a requirement after its release.
- Write each requirement as a list item, with the identifier in bold, then a space and no colon: `- **ISO-7** The controller must ...`.
- Write one requirement in one sentence. Each requirement must be something that a test can show.
- Use "must" for a requirement. Use "must not" for a prohibition.
- Start with the component that does the action: "The controller must ...".
- Give conditions first: "If the host does not answer, the controller must ...".
- Give values with units and limits: "in less than 30 seconds", not "quickly".
- Put requirements that belong together below a level-3 heading.
- An as-built requirement must agree with the code. If the code and the other
  documents disagree, write what the code does and put the difference in "Open items".
- Do not write requirements for behavior that is incorrect. Put incorrect behavior in "Open items",
  with the source location.

## Writing rules (ASD-STE100)

Obey the rules of ASD-STE100. These are the rules that writers break most frequently:

**Words**

1. Use approved words, and only with their approved meaning and part of speech.
   Example: "close" is a verb only. "Test" is a noun only: write "do a test", not "test the unit".
2. Technical names and technical verbs are permitted. Names of components, commands, files,
   states and protocols are technical names. Put commands, file names and literal values in code format.
3. Use one word for one thing. Do not use a different word for the same thing.
4. Do not use these words: "shall", "should", "may", "might", "would", "could", "ensure",
   "via", "utilize", "perform", "provide", "allow", "require", "while", "within", "since" (for cause),
   "as" (for cause), "once" (for "when"). Use "must", "can", "make sure that", "through",
   "use", "do", "give", "let", "need" or "be necessary", "during" or "at the same time", "in",
   "because", "when".
5. Do not use contractions. Write "do not", "cannot", "it is".
6. Do not make noun clusters of more than three words. Use hyphens or prepositions to show the relation.

**Verbs**

7. Use only these forms: the infinitive, the imperative, the simple present, the simple past,
   the simple future, and the past participle as an adjective.
8. Do not use the `-ing` form of a verb, unless it is part of a technical name.
9. Do not use the perfect tenses ("has stopped") or the progressive tenses ("is running").
10. Use the active voice. In a requirement, always name the component that does the action.
    The passive is permitted in a description only if the agent is not known.

**Sentences**

11. A requirement or an instruction has a maximum of 20 words.
12. A descriptive sentence has a maximum of 25 words.
13. Write one instruction in one sentence, unless two actions occur at the same time.
14. Use an article ("the", "a", "an") or a demonstrative before each noun, where English needs one.
15. Do not omit words to make a sentence shorter. Do not use abbreviations that you did not define.
16. Use a vertical list for three or more items.
17. A paragraph has one topic and a maximum of six sentences.
18. Do not use semicolons. Do not use parentheses to add a second statement.

Words in code format, identifiers, numbers and source locations do not count
in the word limits. Text that the product shows or types is quoted as it is.

## Conformance

A person or an agent examines each file against the rules above.
No tool with the licensed STE dictionary examined these files.
