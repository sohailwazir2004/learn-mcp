// A DELIBERATELY BAD version of create_note, kept only to compare with the good one in
// notes-tools.ts. Nothing imports this file, so it is never part of the server.
// Do not copy it. TOOL-DESIGN.md explains each problem.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerBadTool(server: McpServer, kv: KVNamespace): void {
  server.registerTool(
    "process", // Problem 1: the name does not say what it does.
    {
      // Problem 2: no description, so the model has to guess when to call it.
      inputSchema: z.object({
        data: z.string(), // Problem 3: one loose field, with no limit and no meaning.
        type: z.string().optional(), // Problem 4: any word is accepted.
      }),
      // Problem 5: no annotations, so the app cannot tell whether this changes data.
    },
    async ({ data, type }) => {
      // Problem 6: the id is random, so listing newest notes first is impossible.
      // Problem 7: a storage failure surfaces as a raw error with no next step.
      await kv.put(Math.random().toString(), JSON.stringify({ data, type }));
      // Problem 8: "ok" gives no id, so the model cannot refer to what it saved.
      return { content: [{ type: "text", text: "ok" }] };
    },
  );
}
