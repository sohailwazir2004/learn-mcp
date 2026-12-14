import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { registerNotesPrompts } from "./notes-prompts";
import { registerNotesResources } from "./notes-resources";
import { registerNotesTools } from "./notes-tools";

// Tell every client that is listening that the list of note resources has changed.
// It reaches only clients holding a subscriptions/listen stream open on this same copy
// of the Worker. That is fine here: any client can ask resources/list again at any time.
function notesListChanged(): void {
  handler.notify.resourcesChanged();
}

// This "factory" runs once for EVERY request and builds a brand new server.
// Nothing about one request is kept for the next one (the server is stateless).
// Anything that must be remembered goes into Workers KV (the NOTES binding).
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-03", version: "0.3.0" });
  registerNotesTools(server, env.NOTES, notesListChanged);
  registerNotesResources(server, env.NOTES);
  registerNotesPrompts(server);
  return server;
}

// The handler is created once, when the Worker starts. It serves the /mcp path.
const handler = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
