Live MCP URL: https://learn-mcp-step-04.sohailwazir2004.workers.dev/mcp

# Step 04: Sign-in with Better Auth and D1

**Done when:** my live `/mcp` refuses anyone without a token; Claude and ChatGPT can sign in
and use only their own notes; only a company admin can list members; the tests pass; both
screenshots and the defence video are in place.

Project defence video: (to be recorded)

## In my own words

**How does the server know whose notes to show?**

When a person gets the pass, that person also gets their own number. Every person has a
different pass, and that is why someone else cannot see their notes.

## How signing in works

1. An app calls `/mcp` without a token and gets **401**, with the address of the
   discovery document.
2. The app reads it and finds the sign-in server (Better Auth, under `/api/auth`).
3. The app introduces itself. The preferred way is a **Client ID Metadata Document**;
   Dynamic Client Registration is kept only as a fallback.
4. The person signs in with email and password, and presses **Allow**. A first sign-in
   creates a personal company, with them as `admin`.
5. The app gets a token that carries the user and the company. It is only valid for this
   server's `/mcp` address.
6. On **every** request the server checks the token, then looks up the person's role in D1.

## Tested in Claude and ChatGPT (15 December 2026)

| | Claude | ChatGPT |
| --- | --- | --- |
| How the app introduced itself | Client ID Metadata Document | Client ID Metadata Document |
| Sign-in with email and password | Yes | Yes (already signed in in the browser) |
| Create a note | Yes (`claude.png`) | Not tried |
| List notes and company members | Yes | Yes (`chatgpt.png`), saw the note made in Claude |

## Keeping companies and people apart

- Every note key is `org:<orgId>:user:<userId>:note:<id>`. Both ids come from the verified
  token, never from a tool argument.
- `list_company_members` checks the role inside the tool on each call.
- Removing someone from a company works on their next request.
- "The list changed" notices are sent only to the same person's open connections.
- `test/auth.test.ts` proves it: another company cannot read, list or attach a note; a
  member gets 403 from the admin tool; a removed member gets 403.

## Files

| File | What it does |
| --- | --- |
| `src/index.ts` | The front door: pages, sign-in server, protected `/mcp` |
| `src/auth.ts`, `src/auth-options.ts` | Better Auth setup |
| `src/identity.ts` | Who is calling, and their role |
| `src/mcp.ts` | The MCP server for one signed-in person |
| `src/members-tool.ts` | The admin-only tool |
| `src/pages.ts` | Sign-in, company choice and Allow pages |
| `src/client-metadata-fetch.ts` | Downloads an app's description safely |
| `migrations/0001_auth.sql` | The sign-in tables (`npm run schema` makes it) |

## Run it

```bash
npm install
npm run typecheck
npm test
npm run dev
```

Local runs need `.dev.vars` (copy `.dev.vars.example`) and the tables:
`npx cf d1 migrations apply a0ba903d-6601-4dfa-afa1-40cda3545d7f --local`.

## Known limits

- Anyone can create an account, and email addresses are not verified. Use made-up data only.
- There is no page for inviting people into a company yet.
- A note saved before step 4 does not appear here: this step has its own empty store.
- Better Auth's password hashing may need more CPU time than Cloudflare's free plan allows.
  To be checked after deploying.

## Reflection

**What I learned:** I learned about sign-in: why it is needed and where; what a token is
and why it is needed; and then how to connect Claude and ChatGPT.

**What was hard and how I got past it:** (to be written)

**What I will learn next on my own:** (to be written)
