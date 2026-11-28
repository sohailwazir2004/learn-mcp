import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const PROTOCOL_VERSION = "2026-07-28";

// The parts of a tool result that these tests look at.
interface ToolResult {
  isError?: boolean;
  content: { type: string; text: string }[];
  structuredContent?: Record<string, unknown>;
}

// Send one tools/call request to our Worker, the way an MCP client does.
async function callTool(
  id: number,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const response = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      // Real HTTP clients always send Host. The handler checks it for safety.
      Host: "localhost",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": PROTOCOL_VERSION,
      "Mcp-Method": "tools/call",
      "Mcp-Name": name,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        name,
        arguments: args,
        // Since the 2026-07-28 spec, every request describes its own client.
        _meta: {
          [PROTOCOL_VERSION_META_KEY]: PROTOCOL_VERSION,
          [CLIENT_INFO_META_KEY]: { name: "test-client", version: "1.0.0" },
          [CLIENT_CAPABILITIES_META_KEY]: {},
        },
      },
    }),
  });

  const text = await response.text();
  expect(response.status, text).toBe(200);

  // The server may answer with plain JSON or with an event stream ("data: ..." lines).
  const isStream = response.headers
    .get("content-type")
    ?.includes("text/event-stream");
  const json = isStream
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length))
        .at(-1)!
    : text;

  const message = JSON.parse(json) as { id: number; result: ToolResult };
  expect(message.id).toBe(id);
  return message.result;
}

describe("greet", () => {
  it("gives each of 20 requests sent together its own name", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Person-${i}`);

    const results = await Promise.all(
      names.map((name, i) => callTool(i + 1, "greet", { name })),
    );

    results.forEach((result, i) => {
      expect(result.structuredContent).toEqual({
        greeting: `Hello, ${names[i]}! Welcome to Stockroom.`,
      });
    });
  });

  it("refuses an empty name", async () => {
    const result = await callTool(1, "greet", { name: "   " });
    expect(result.isError).toBe(true);
  });
});

describe("get_time", () => {
  it("uses UTC when no timezone is given", async () => {
    const result = await callTool(1, "get_time", {});
    expect(result.structuredContent?.timezone).toBe("UTC");
  });

  it("accepts an IANA timezone", async () => {
    const result = await callTool(1, "get_time", { timezone: "Asia/Karachi" });
    expect(result.structuredContent?.timezone).toBe("Asia/Karachi");
  });

  it("explains how to fix a wrong timezone", async () => {
    const result = await callTool(1, "get_time", { timezone: "Mars/Base" });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("IANA");
  });
});
