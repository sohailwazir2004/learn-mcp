import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// This "factory" runs once for EVERY request and builds a brand new server.
// Nothing about one request is kept for the next one (the server is stateless).
function createServer() {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "0.1.0" });

  // Tool 1: say hello.
  // The model reads the name, description and schema to decide when to call it.
  server.registerTool(
    "greet",
    {
      title: "Greet a person",
      description:
        "Greet a person by name. Use this when the user asks you to greet or welcome someone.",
      inputSchema: z.object({
        name: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .describe("The name of the person to greet"),
      }),
      outputSchema: z.object({ greeting: z.string() }),
      // This tool changes nothing and talks to no outside system.
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name }) => {
      const greeting = `Hello, ${name}! Welcome to Stockroom.`;
      return {
        content: [{ type: "text", text: greeting }],
        structuredContent: { greeting },
      };
    },
  );

  // Tool 2: tell the current time.
  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Get the current date and time in a timezone. Use this when the user asks what time or date it is.",
      inputSchema: z.object({
        timezone: z
          .string()
          .max(100)
          .optional()
          .describe(
            'IANA timezone name, for example "Asia/Karachi" or "Europe/London". Defaults to UTC.',
          ),
      }),
      outputSchema: z.object({
        timezone: z.string(),
        utc: z.string(),
        localTime: z.string(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ timezone = "UTC" }) => {
      const now = new Date();
      let localTime: string;

      try {
        // Intl throws an error if the timezone name does not exist.
        localTime = new Intl.DateTimeFormat("en-GB", {
          timeZone: timezone,
          dateStyle: "full",
          timeStyle: "long",
        }).format(now);
      } catch {
        // A "recoverable" error: it tells the model how to fix its next call.
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Unknown timezone "${timezone}". Use an IANA name such as "Asia/Karachi", or leave it empty for UTC.`,
            },
          ],
        };
      }

      const result = { timezone, utc: now.toISOString(), localTime };
      return {
        content: [{ type: "text", text: `${localTime} (${timezone})` }],
        structuredContent: result,
      };
    },
  );

  return server;
}

// The handler is created once, when the Worker starts. It serves the /mcp path.
const handler = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
