// A tiny MCP client for tests: it builds requests the way a 2026-07-28 client does.

import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import { createExecutionContext } from "cloudflare:test";
import { expect } from "vitest";
import type { Identity } from "../src/identity";
import { serveMcp } from "../src/mcp";

const PROTOCOL_VERSION = "2026-07-28";

export function mcpRequest(
  method: string,
  params: Record<string, unknown>,
  name?: string,
): Request {
  return new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      Host: "localhost",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": PROTOCOL_VERSION,
      "Mcp-Method": method,
      ...(name ? { "Mcp-Name": name } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          [PROTOCOL_VERSION_META_KEY]: PROTOCOL_VERSION,
          [CLIENT_INFO_META_KEY]: { name: "test-client", version: "1.0.0" },
          [CLIENT_CAPABILITIES_META_KEY]: {},
        },
      },
    }),
  });
}

// The tool tests start after sign-in, as this person. auth.test.ts covers sign-in itself.
export const TEST_IDENTITY: Identity = { userId: "test-user", orgId: "test-company", role: "admin" };

export function callMcp(request: Request): Promise<Response> {
  return serveMcp(request, TEST_IDENTITY, createExecutionContext());
}

interface Reply<T> {
  result?: T;
  error?: { code: number; message: string };
}

async function reply<T>(
  method: string,
  params: Record<string, unknown>,
  name?: string,
): Promise<Reply<T>> {
  const response = await callMcp(mcpRequest(method, params, name));
  const text = await response.text();
  // The server may answer with plain JSON or with an event stream ("data: ..." lines).
  const isStream = response.headers.get("content-type")?.includes("text/event-stream");
  const json = isStream
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length))
        .at(-1)!
    : text;
  return JSON.parse(json) as Reply<T>;
}

export async function send<T>(
  method: string,
  params: Record<string, unknown>,
  name?: string,
): Promise<T> {
  const message = await reply<T>(method, params, name);
  expect(message.error, JSON.stringify(message.error)).toBeUndefined();
  return message.result!;
}

export async function sendForError(
  method: string,
  params: Record<string, unknown>,
  name?: string,
): Promise<{ code: number; message: string }> {
  const message = await reply<unknown>(method, params, name);
  expect(message.error, JSON.stringify(message.result)).toBeDefined();
  return message.error!;
}
