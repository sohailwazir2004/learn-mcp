Live MCP URL: https://learn-mcp-step-01.sohailwazir2004.workers.dev/mcp

# Step 01: Hello World MCP server

**Done when:** both tools work from my live `/mcp` address in Claude and ChatGPT, the tests pass,
and both screenshots are saved.

## What I built

**What is an MCP server?**

An MCP server is a program that gives an AI app tools it can use. It follows a common set of
rules called MCP (Model Context Protocol). My server runs on Cloudflare, and I connected it to
Claude and ChatGPT.

**What do my two tools do?**

- `greet` takes a name and sends back a friendly welcome.
- `get_time` gives the current date and time for a timezone. If I give no timezone, it uses UTC.
  If the timezone is wrong, it explains how to fix it.

Neither tool changes any data.

**Why does the server create a new `McpServer` for every request?**

So that requests stay separate. The server remembers nothing from one request to the next, and
one person's answer does not get mixed with another's. My test sends 20 greetings together and
checks that each one gets its own name back.

## Run it on my laptop

Run these inside `step-01-hello-world/`.

```bash
npm install
npm run dev
```

The server is then at `http://localhost:8787/mcp`. In a second terminal, open the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector
```

Choose the **Streamable HTTP** transport, enter the address above, connect, and list the tools.

## Check it

```bash
npm run typecheck
npm test
```

The tests send 20 `greet` requests together and check that no names get mixed up.
They also check an empty name, the default timezone, a valid timezone and a wrong timezone.

Note: the test tool (`@cloudflare/vitest-pool-workers` 0.23.0) includes a runtime that stops at
2026-08-22, so `vitest.config.ts` uses that date for tests only. The package has been renamed to
`@cloudflare/vitest-plugin`.

## Put it online

```bash
npx wrangler login
npm run deploy
```

Then write the public URL, ending in `/mcp`, on the first line of this file.
