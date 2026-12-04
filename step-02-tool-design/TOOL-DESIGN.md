# Tool design: a bad tool next to a good one

The model never reads the server's code. It chooses a tool using only the tool's **name**,
**description**, **input schema** and **annotations**.

- Bad version: [`src/bad-design.example.ts`](src/bad-design.example.ts) (never registered)
- Good version: `create_note` in [`src/notes-tools.ts`](src/notes-tools.ts)

## Side by side

| Part | Bad: `process` | Good: `create_note` | Why the good one works better |
| --- | --- | --- | --- |
| Name | `process` | `create_note` | The name alone says the action and the thing. |
| Description | none | Says what it does, when to use it, and that it never edits | The model knows when to call it and when not to. |
| Fields | `data`, any text | `customer`, `title`, `body`, `kind` | The model knows what belongs in each box. |
| Limits | none | required, trimmed, maximum lengths, one-line titles | Bad input is stopped before anything is saved. |
| Choices | any word | `call`, `meeting`, `email`, `other` | No `Call`, `phone` and `phonecall` for the same thing. |
| Annotations | none | adds data, not destructive, not safe to repeat | The app can decide when to ask the user first. |
| Result | `ok` | summary text plus the saved note and its id | The model can use the id in its next call. |
| Errors | raw exception | short message with a next step | The model can recover instead of giving up. |

Asked to "note that Ali at Karachi Foods wants a price list on Friday", the model has to
guess that `process` saves anything at all, and what to put in `data`. With `create_note`
the sentence maps directly onto the fields.

## A checklist for a well-designed tool

1. The name is a verb and a noun.
2. The description says what it does, when to use it, what it does not do, and which
   sister tool to use instead.
3. Every input has a type, a limit and a short explanation.
4. Reading and writing are separate tools.
5. The result has a short text and structured content, including ids.
6. Errors say what to do next.
7. Annotations are honest.
8. Results stay small (lists are paged).

## Granularity: why four tools

One `manage_notes` tool with an `action` field would mix reading and deleting, so no
annotation could be true for it. Four tools let each one be labelled correctly.
Listing and reading are separate so that a list stays small and the full text is only
sent when it is needed.

## Annotations

| Tool | `readOnlyHint` | `destructiveHint` | `idempotentHint` |
| --- | --- | --- | --- |
| `list_notes` | true | (not needed) | (not needed) |
| `get_note` | true | (not needed) | (not needed) |
| `create_note` | false | false | false |
| `delete_note` | false | true | true |

All four set `openWorldHint: false`: they only touch this server's own notes.

Apps such as Claude and ChatGPT can use these hints to decide which calls to run
smoothly and which to confirm with the user. Each app decides for itself, and its
settings matter too. A hint is **not** a security control: it describes a tool, it does
not stop anyone from calling it.

## Why not keep notes in memory?

Cloudflare can run many copies of a Worker and restart any copy at any time. A note kept
in a variable would exist in one copy only and vanish on restart, so a note you just saved
could be missing on the next question. Workers KV is shared by all copies. KV can take up
to a minute to show a change everywhere, which is acceptable for these notes.

## Limits of this step

There is no sign-in until step 4, so anyone who knows the server's address can read,
add and delete notes. Use made-up data only.
