Live MCP URL: https://learn-mcp-step-03.sohailwazir2004.workers.dev/mcp

# Step 03: Resources and prompts

**Done when:** my live `/mcp` address lists each note as a `note://{id}` resource and offers
the `summarize_notes` prompt, a note can be attached and the prompt run in Claude (and in
ChatGPT, or I record what ChatGPT shows), the tests pass, and both screenshots are saved.

## In my own words

**What is the difference between a tool, a resource and a prompt?**

**Tool:** a tool is something you use to get some work done. In everyday life it can be a shovel
or anything else; in AI terms, Claude Code is a tool.

**Resource:** a resource is a customer note in which the customer's information and
requirements are written.

**Prompt:** a prompt is when you tell the AI what to do and how to do it.

## Tool, resource or prompt?

| Feature | What it is | Who chooses | Why |
| --- | --- | --- | --- |
| `list_notes` | tool | the model | It finds notes while answering, and pages through them. |
| `get_note` | tool | the model | The model needs the text when a question calls for it. |
| `create_note` | tool | the model | It changes data, so it cannot be a resource. |
| `delete_note` | tool | the model | It changes data and cannot be undone. |
| `note://{id}` | resource | the person or the app | It is read-only data with a fixed address, to attach on purpose. |
| `summarize_notes` | prompt | the person | A ready-made request the person picks from a menu. |

**Should anything move?** No. `get_note` and `note://{id}` return the same note on purpose:
not every app lets people attach resources, so the tool keeps the note reachable everywhere.
The summary stays a prompt for now; it is a good candidate for a skill in step 10.

## Why MCP prompts are rarely used today

A person has to know the prompt exists, find it in a menu and pick it, and apps show prompts
in different ways or not at all. A **skill served over MCP** (step 10) is different:

| | Prompt | Skill over MCP |
| --- | --- | --- |
| Who picks it | the person | the model, when the task needs it |
| When it loads | when the person picks it | when the model decides it is relevant |
| Across apps | depends on the app showing a menu | the person does not need a menu |

Client support for skills is still rolling out; step 10 covers that.

## What each app showed (15 December 2026)

| App | Resources | Prompt | Tools |
| --- | --- | --- | --- |
| Claude (claude.ai) | Under **+ → Plugins → Files**, the note could be attached | **Summarize my notes** was in the same menu and asked for the optional tag | Used |
| ChatGPT (free) | None in the **+** menu | None in the **+** menu | Used; ChatGPT said it could see only the tools |

Because `list_notes` and `get_note` are tools, the notes are still reachable in ChatGPT.
Screenshots: `claude.png` and `chatgpt.png`.

## Choices I made

- The step asks for an optional `tag`. These notes have no tag field, so the tag is the
  note's kind: `call`, `meeting`, `email` or `other`.
- `resources/list` shows the newest 50 notes. Older ones can still be read by address.
- The prompt only writes a request. It does not read or change any note itself.
- Note text is labelled as saved data, not instructions, because a person typed it.
- Wrangler is 4.171.0 and the tests use `@cloudflare/vitest-plugin`.

## What is in this folder

| File | What it does |
| --- | --- |
| `src/index.ts` | Starts the server and sends the list-changed notification |
| `src/notes-tools.ts` | The four tools |
| `src/notes-resources.ts` | The `note://{id}` resources |
| `src/notes-prompts.ts` | The `summarize_notes` prompt |
| `src/notes-store.ts` | Saving, reading, listing and deleting notes in Workers KV |
| `src/bad-design.example.ts` | A deliberately bad tool from step 2, never registered |
| `test/` | Tests, and the small test client they share |

## Run and check it

```bash
npm install
npm run typecheck
npm test
npm run dev
```

The server is then at `http://localhost:8787/mcp`.

## Watch the notification arrive

With `npm run dev` running, use two **Git Bash** terminals. In both, paste this first:

```bash
URL=http://localhost:8787/mcp
META='"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"curl","version":"1.0"},"io.modelcontextprotocol/clientCapabilities":{}}'
HEAD=(-H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -H 'MCP-Protocol-Version: 2026-07-28')
```

Terminal 1 holds a `subscriptions/listen` stream open:

```bash
curl -N "$URL" "${HEAD[@]}" -H 'Mcp-Method: subscriptions/listen' \
  -d '{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{"notifications":{"resourcesListChanged":true},'"$META"'}}'
```

Terminal 2 creates a note:

```bash
curl "$URL" "${HEAD[@]}" -H 'Mcp-Method: tools/call' -H 'Mcp-Name: create_note' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"create_note","arguments":{"customer":"Karachi Foods","title":"Made-up test","body":"Made-up test note."},'"$META"'}}'
```

Terminal 1 then prints `notifications/resources/list_changed`.

The notification reaches only clients that have a stream open on the same running copy of
the Worker, because the server keeps no list of listeners anywhere else. That is fine here:
a client can ask `resources/list` again at any time and gets the truth from KV.

## Known limits

- There is no sign-in until step 4, so only made-up data goes in.
- On Cloudflare, two requests may reach different copies of the Worker, so a listener can
  miss a notification.
- Workers KV can take up to a minute to show a change everywhere.

## Reflection

**What I learned:** today I learned that with the Stockroom plugin we can read customer notes,
organize them by customer and identify pending follow-ups.

**What was hard and how I got past it:** I found it difficult to understand the plugin's tools
and resources. I checked the available tools and understood that the plugin can manage notes,
but a separate resource library or prompts are not available.

**What I will learn next on my own:** how to manage and automate customer notes better.
