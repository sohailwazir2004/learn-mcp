import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import { env, exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Note, NoteSummary } from "../src/notes-store";

const PROTOCOL_VERSION = "2026-07-28";

// The parts of a tool result that these tests look at.
interface ToolResult {
  isError?: boolean;
  content: { type: string; text: string }[];
  structuredContent?: Record<string, unknown>;
}

interface ToolInfo {
  name: string;
  description?: string;
  annotations?: Record<string, boolean>;
}

// Send one request to our Worker, the way an MCP client does.
async function send<T>(
  id: number,
  method: string,
  params: Record<string, unknown>,
  toolName?: string,
): Promise<T> {
  const response = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      // Real HTTP clients always send Host. The handler checks it for safety.
      Host: "localhost",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": PROTOCOL_VERSION,
      "Mcp-Method": method,
      ...(toolName ? { "Mcp-Name": toolName } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      params: {
        ...params,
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

  const message = JSON.parse(json) as { id: number; result: T };
  expect(message.id).toBe(id);
  return message.result;
}

function callTool(
  name: string,
  args: Record<string, unknown>,
  id = 1,
): Promise<ToolResult> {
  return send<ToolResult>(id, "tools/call", { name, arguments: args }, name);
}

const sample = {
  customer: "Karachi Foods",
  title: "Ali wants a price list on Friday",
  body: "Called Ali. He wants the new price list on Friday.",
  kind: "call",
};

async function createSample(overrides: Record<string, unknown> = {}): Promise<Note> {
  const result = await callTool("create_note", { ...sample, ...overrides });
  expect(result.isError, result.content[0]?.text).toBeFalsy();
  return result.structuredContent?.note as Note;
}

async function list(args: Record<string, unknown> = {}) {
  const result = await callTool("list_notes", args);
  expect(result.isError, result.content[0]?.text).toBeFalsy();
  return result.structuredContent as { notes: NoteSummary[]; nextCursor?: string };
}

afterEach(() => {
  vi.restoreAllMocks();
});

// Every test starts with an empty notes store.
beforeEach(async () => {
  const page = await env.NOTES.list();
  await Promise.all(page.keys.map((key) => env.NOTES.delete(key.name)));
});

describe("the tool list", () => {
  it("offers exactly the four notes tools, with honest annotations", async () => {
    const { tools } = await send<{ tools: ToolInfo[] }>(1, "tools/list", {});
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));

    expect(Object.keys(byName).sort()).toEqual([
      "create_note",
      "delete_note",
      "get_note",
      "list_notes",
    ]);
    expect(tools.every((tool) => tool.description)).toBe(true);
    expect(byName.list_notes?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get_note?.annotations?.readOnlyHint).toBe(true);
    expect(byName.create_note?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
    });
    expect(byName.delete_note?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    });
  });
});

describe("create_note and get_note", () => {
  it("saves a note that can be read back", async () => {
    const created = await createSample();
    const result = await callTool("get_note", { id: created.id });

    expect(result.structuredContent?.note).toEqual(created);
    expect(result.content[0]?.text).toContain(sample.body);
  });

  it("uses the kind 'other' when none is given", async () => {
    const created = await createSample({ kind: undefined });
    expect(created.kind).toBe("other");
  });

  it("keeps 20 notes saved at the same moment separate", async () => {
    const titles = Array.from({ length: 20 }, (_, i) => `Note ${i}`);
    const results = await Promise.all(
      titles.map((title, i) => callTool("create_note", { ...sample, title }, i + 1)),
    );
    const notes = results.map((result) => result.structuredContent?.note as Note);

    expect(notes.map((note) => note.title)).toEqual(titles);
    expect(new Set(notes.map((note) => note.id)).size).toBe(20);
  });

  it("accepts long text in another script", async () => {
    const created = await createSample({
      customer: "کراچی فوڈز".repeat(7),
      title: "قیمت".repeat(25),
    });
    const { notes } = await list();
    expect(notes[0]?.title).toBe(created.title);
  });

  it.each([
    ["an empty title", { title: "   " }],
    ["a title with a line break", { title: "one\ntwo" }],
    ["a title with a hidden line separator", { title: "one\u2028two" }],
    ["a title that is too long", { title: "x".repeat(101) }],
    ["a customer that is too long", { customer: "x".repeat(81) }],
    ["a body that is too long", { body: "x".repeat(4001) }],
    ["an unknown kind", { kind: "phonecall" }],
    ["a missing customer", { customer: undefined }],
  ])("refuses %s and saves nothing", async (_label, change) => {
    const result = await callTool("create_note", { ...sample, ...change });

    expect(result.isError).toBe(true);
    expect((await list()).notes).toEqual([]);
  });
});

describe("list_notes", () => {
  it("says so when there are no notes", async () => {
    expect(await list()).toEqual({ notes: [] });
  });

  it("shows newest first, without the full text", async () => {
    await createSample({ title: "older" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await createSample({ title: "newer" });
    const { notes } = await list();

    expect(notes.map((note) => note.title)).toEqual(["newer", "older"]);
    expect(notes[0]).not.toHaveProperty("body");
  });

  it("returns notes page by page", async () => {
    for (const title of ["a", "b", "c"]) await createSample({ title });

    const first = await list({ limit: 2 });
    expect(first.notes).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();

    const second = await list({ limit: 2, cursor: first.nextCursor });
    expect(second.notes).toHaveLength(1);
    expect(second.nextCursor).toBeUndefined();

    const ids = [...first.notes, ...second.notes].map((note) => note.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("refuses a limit above 50", async () => {
    const result = await callTool("list_notes", { limit: 51 });
    expect(result.isError).toBe(true);
  });
});

describe("delete_note", () => {
  it("deletes only the chosen note", async () => {
    const keep = await createSample({ title: "keep" });
    const remove = await createSample({ title: "remove" });

    const result = await callTool("delete_note", { id: remove.id });
    expect(result.structuredContent).toEqual({
      id: remove.id,
      title: "remove",
      deleted: true,
    });
    expect((await list()).notes.map((note) => note.id)).toEqual([keep.id]);
  });

  it("explains what to do when the note is already gone", async () => {
    const created = await createSample();
    await callTool("delete_note", { id: created.id });
    const again = await callTool("delete_note", { id: created.id });

    expect(again.isError).toBe(true);
    expect(again.content[0]?.text).toContain("list_notes");
  });
});

describe("recoverable errors", () => {
  it("explains an id that does not exist", async () => {
    const result = await callTool("get_note", { id: "0000000000000-00000000" });

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("list_notes");
  });

  it("hides the details when the notes store fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(env.NOTES, "get").mockRejectedValue(new Error("secret internal detail"));

    const result = await callTool("get_note", { id: "0000000000000-00000000" });

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("try again");
    expect(result.content[0]?.text).not.toContain("secret internal detail");
  });

  it.each(["get_note", "delete_note"])(
    "%s explains a badly formed id",
    async (tool) => {
      const result = await callTool(tool, { id: "the Karachi note" });

      expect(result.isError).toBe(true);
      expect(result.content[0]?.text).toContain("list_notes");
    },
  );
});
