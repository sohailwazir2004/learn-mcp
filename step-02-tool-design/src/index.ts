import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { registerNotesTools } from "./notes-tools";

// This "factory" runs once for EVERY request and builds a brand new server.
// Nothing about one request is kept for the next one (the server is stateless).
// Anything that must be remembered goes into Workers KV (the NOTES binding).
function createServer() {
  const server = new McpServer({ name: "learn-mcp-step-02", version: "0.2.0" });
  registerNotesTools(server, env.NOTES);
  return server;
}

// The handler is created once, when the Worker starts. It serves the /mcp path.
const handler = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
