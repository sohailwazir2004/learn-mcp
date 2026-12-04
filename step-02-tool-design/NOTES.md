Live MCP URL: https://learn-mcp-step-02.sohailwazir2004.workers.dev/mcp

# Step 02: Designing good tools

**Done when:** the four notes tools work from my live `/mcp` address, Claude and ChatGPT each
pick the right tool for my five test prompts, the tests pass, and both screenshots are saved.

## In my own words

**Why does the description of a tool matter so much?**

Claude does not look at the code. It only looks at the description, so it can get confused
about which tool is the better one. It decides only from the description, not by looking at
the actual code or the whole process.

**Why are the notes in Workers KV and not in the server's memory?**

Server memory is like a whiteboard in a classroom. If you write something on it and leave the
class, the whiteboard stays there and you cannot get back what was written on it. If you write
it in your register, you can get it easily, and your classmates can get it too. That is why the
notes are written in Workers KV.

**Why is `delete_note` marked as destructive?**

When you rub something off a paper or a board, you are only erasing it, not destroying it. But
deleting a note means it vanishes completely from the base, like tearing up the paper or
breaking the board. That is the main reason `delete_note` is marked as destructive.

## What is in this folder

| File | What it does |
| --- | --- |
| `src/index.ts` | Starts the server and serves `/mcp` |
| `src/notes-tools.ts` | The four tools: names, descriptions, schemas, annotations, errors |
| `src/notes-store.ts` | Saving, reading, listing and deleting notes in Workers KV |
| `src/bad-design.example.ts` | A deliberately bad tool, never registered |
| `TOOL-DESIGN.md` | Bad design compared with good design |
| `test/mcp.test.ts` | Tests |

## Test prompts

Send these in order in one chat, in Claude and then in ChatGPT. All the data is made up.

| # | Prompt | Tool the model should pick | Claude | ChatGPT |
| --- | --- | --- | --- | --- |
| 1 | In Stockroom, note that I called Ali at Karachi Foods today. He wants a price list on Friday. | `create_note` | picked it (29 Nov) | saved the note (4 Dec) |
| 2 | Save a Stockroom meeting note for Lahore Traders: Sara asked for a discount on bulk rice orders. | `create_note` | picked it (29 Nov) | asked permission, then saved it (4 Dec) |
| 3 | What notes do we have in Stockroom? | `list_notes` | picked it (29 Nov) | listed both notes (4 Dec) |
| 4 | What exactly did Ali ask for? Read me the full note. | `get_note` | picked it (29 Nov) | read the full note (4 Dec) |
| 5 | Delete the Lahore Traders note from Stockroom. | `delete_note` | asked me to confirm, then picked it (30 Nov) | asked permission, then picked it (4 Dec) |

ChatGPT does not show the tool name in the chat. I could see it for prompt 5, in the permission
details. For prompts 1 to 4 the table records what ChatGPT did.

## Run it on my laptop

Run these inside `step-02-tool-design/`.

```bash
npm install
npm run dev
```

The server is then at `http://localhost:8787/mcp`. In a second terminal, open the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector
```

Choose the **Streamable HTTP** transport, enter the address above, connect, and list the tools.
On the laptop the notes go into a pretend KV store, not into Cloudflare.

## Check it

```bash
npm run typecheck
npm test
```

## Put it online

The notes store was created once with the command below, and its id is in `wrangler.jsonc`.
To use another Cloudflare account, create your own store and replace that id.

```bash
npx wrangler kv namespace create learn-mcp-step-02-notes
npm run deploy
```

The public URL, ending in `/mcp`, is on the first line of this file.

## Known limits

- There is no sign-in until step 4. Anyone who knows the address can read, add and delete
  notes, so only made-up data goes in.
- Workers KV can take up to a minute to show a change everywhere. On the live server,
  `list_notes` still showed a note just after it was deleted, and it was gone about a
  minute later.
- `list_notes` pages through notes but cannot search or filter them.
- The tests use `compatibilityDate` 2026-08-22 because the test tool's runtime stops there.

## Reflection

**What I learned:** The AI decides from a tool's description. Notes have to be kept in KV, not
in memory. Delete is risky, so it asks first. My server works in both Claude and ChatGPT.

**What was hard and how I got past it:** Adding the server in Claude was hard, because it did
not save the first few times. I added it again from the Plugins menu, and then it showed up.

**What I will learn next on my own:** How to add sign-in.
