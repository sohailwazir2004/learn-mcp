// The MCP server for one signed-in person.

import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Identity } from "./identity";
import { registerMembersTool } from "./members-tool";
import { registerNotesPrompts } from "./notes-prompts";
import { registerNotesResources } from "./notes-resources";
import { notesStore, type NotesStore } from "./notes-store";
import { registerNotesTools } from "./notes-tools";

// Carries the caller through one request, so concurrent requests never mix.
const caller = new AsyncLocalStorage<Identity>();

function currentCaller(): Identity {
  const identity = caller.getStore();
  if (!identity) throw new Error("No signed-in caller");
  return identity;
}

function createHandler(store: NotesStore) {
  // "The list changed" notices go through this handler, which serves one person only,
  // so nobody hears about another person's notes.
  const handler = createMcpHandler(() => {
    const server = new McpServer({ name: "learn-mcp-step-04", version: "0.4.0" });
    registerNotesTools(server, store, () => handler.notify.resourcesChanged());
    registerNotesResources(server, store);
    registerNotesPrompts(server);
    registerMembersTool(server, currentCaller);
    return server;
  });
  return handler;
}

// Only the open connections used for notices, never notes. Kept small on purpose.
const handlers = new Map<string, ReturnType<typeof createHandler>>();
const MAX_HANDLERS = 500;

export function serveMcp(
  request: Request,
  identity: Identity,
  ctx: ExecutionContext,
): Promise<Response> {
  const store = notesStore(env.NOTES, identity.orgId, identity.userId);
  let handler = handlers.get(store.prefix);
  if (!handler) {
    if (handlers.size >= MAX_HANDLERS) handlers.clear();
    handler = createHandler(store);
    handlers.set(store.prefix, handler);
  }
  const chosen = handler;
  return caller.run(identity, async () => chosen(request, env, ctx));
}
