// Signs in the way an AI app does (register, authorize with PKCE, consent, token), then
// checks who can reach what.

import { applyD1Migrations, type D1Migration } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { mcpRequest } from "./mcp-client";

const BASE = "http://localhost:5173";
const REDIRECT = "http://localhost:8976/callback";

beforeAll(async () => {
  const { TEST_MIGRATIONS } = env as unknown as { TEST_MIGRATIONS: D1Migration[] };
  await applyD1Migrations(env.DB, TEST_MIGRATIONS);
});

const worker = (url: string, init?: RequestInit) =>
  exports.default!.fetch(new Request(url, { redirect: "manual", ...init }));

let visitor = 0;

// A tiny browser: keeps cookies, and uses its own address so sign-up limits don't mix.
function browser() {
  const cookies = new Map<string, string>();
  const ip = `203.0.113.${++visitor}`;
  return async (path: string, body?: Record<string, unknown>) => {
    const response = await worker(new URL(path, BASE).href, {
      method: body ? "POST" : "GET",
      headers: {
        Origin: BASE,
        "cf-connecting-ip": ip,
        Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair!.indexOf("=");
      cookies.set(pair!.slice(0, at), pair!.slice(at + 1));
    }
    return response;
  };
}

type Page = ReturnType<typeof browser>;

async function signUp(email: string): Promise<{ page: Page; userId: string }> {
  const page = browser();
  const response = await page("/api/auth/sign-up/email", {
    email,
    name: email.split("@")[0],
    password: "test-password-123",
  });
  const data = (await response.json()) as { user: { id: string } };
  expect(response.status, JSON.stringify(data)).toBe(200);
  return { page, userId: data.user.id };
}

// Connect an AI app for a signed-in person and return the access token.
async function connect(page: Page): Promise<string> {
  const registered = await page("/api/auth/oauth2/register", {
    client_name: "Test app",
    redirect_uris: [REDIRECT],
    token_endpoint_auth_method: "none",
    application_type: "native",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  });
  const client = (await registered.json()) as { client_id: string };
  expect(client.client_id, JSON.stringify(client)).toBeTruthy();

  const verifier = crypto.randomUUID() + crypto.randomUUID();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  const query = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: REDIRECT,
    scope: "openid offline_access",
    state: "xyz",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: `${BASE}/mcp`,
  });

  const next = await redirectOf(await page(`/api/auth/oauth2/authorize?${query}`));
  expect(next.pathname).toBe("/consent");
  const allowed = await redirectOf(
    await page("/api/auth/oauth2/consent", { accept: true, oauth_query: next.search.slice(1) }),
  );
  const code = allowed.searchParams.get("code");
  expect(code, allowed.href).toBeTruthy();

  const response = await worker(`${BASE}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.client_id,
      code: code!,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      resource: `${BASE}/mcp`,
    }).toString(),
  });
  const tokens = (await response.json()) as { access_token: string };
  expect(tokens.access_token, JSON.stringify(tokens)).toBeTruthy();
  return tokens.access_token;
}

async function redirectOf(response: Response): Promise<URL> {
  const location =
    response.headers.get("location") ?? ((await response.json()) as { url?: string }).url;
  expect(location, `status ${response.status}`).toBeTruthy();
  return new URL(location!, BASE);
}

function withToken(request: Request, token: string): Request {
  const headers = new Headers(request.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Host", "localhost:5173");
  return new Request(`${BASE}/mcp`, { method: "POST", headers, body: request.body });
}

interface ToolResult {
  isError?: boolean;
  content: { text: string }[];
  structuredContent?: { note?: { id: string }; notes?: unknown[] };
}

async function mcp(token: string, method: string, params: Record<string, unknown>, name?: string) {
  const response = await exports.default!.fetch(
    withToken(mcpRequest(method, params, name), token),
  );
  const text = await response.text();
  const json = text.startsWith("{")
    ? text
    : text.split("\n").filter((l) => l.startsWith("data:")).at(-1)!.slice(5);
  return { status: response.status, body: JSON.parse(json) as { result?: any; error?: unknown } };
}

async function tool(token: string, name: string, args: Record<string, unknown> = {}) {
  const reply = await mcp(token, "tools/call", { name, arguments: args }, name);
  expect(reply.status, JSON.stringify(reply.body)).toBe(200);
  return reply.body.result as ToolResult;
}

const companyOf = async (userId: string) =>
  (await env.DB.prepare('select "organizationId" as id from "member" where "userId" = ?1')
    .bind(userId)
    .first<{ id: string }>())!.id;

describe("without a valid token", () => {
  it("answers 401 and says where to sign in", async () => {
    const response = await exports.default!.fetch(mcpRequest("tools/list", {}));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("resource_metadata=");
  });

  it("refuses a made-up token", async () => {
    const reply = await mcp("not-a-real-token", "tools/list", {});
    expect(reply.status).toBe(401);
  });

  it("publishes the discovery documents", async () => {
    const resource = await worker(`${BASE}/.well-known/oauth-protected-resource/mcp`);
    expect(resource.status).toBe(200);
    expect(await resource.json()).toMatchObject({ resource: `${BASE}/mcp` });
    const server = await worker(`${BASE}/.well-known/oauth-authorization-server/api/auth`);
    expect(server.status).toBe(200);
    expect(await server.json()).toMatchObject({
      issuer: `${BASE}/api/auth`,
      client_id_metadata_document_supported: true,
    });
  });
});

describe("after signing in", () => {
  it("keeps each person's notes to themselves, and lets only admins list members", async () => {
    const alice = await signUp("alice@example.com");
    const aliceToken = await connect(alice.page);
    const created = await tool(aliceToken, "create_note", {
      customer: "Karachi Foods",
      title: "Made-up note",
      body: "Alice only",
      kind: "call",
    });
    const id = created.structuredContent!.note!.id;
    const aliceCompany = await companyOf(alice.userId);

    // Another company cannot read it by id, list it, or attach it.
    const carol = await signUp("carol@example.com");
    const carolToken = await connect(carol.page);
    expect(await companyOf(carol.userId)).not.toBe(aliceCompany);
    expect((await tool(carolToken, "get_note", { id })).isError).toBe(true);
    expect((await tool(carolToken, "list_notes")).structuredContent!.notes).toEqual([]);
    const read = await mcp(carolToken, "resources/read", { uri: `note://${id}` }, `note://${id}`);
    expect(read.body.error).toBeDefined();

    // A member of Alice's company cannot read her note or use the admin tool.
    const bob = await signUp("bob@example.com");
    await env.DB.prepare('delete from "member" where "userId" = ?1').bind(bob.userId).run();
    await env.DB.prepare(
      `insert into "member" ("id","organizationId","userId","role","createdAt") values ('m-bob', ?1, ?2, 'member', ?3)`,
    )
      .bind(aliceCompany, bob.userId, new Date().toISOString())
      .run();
    const bobPage = browser();
    await bobPage("/api/auth/sign-in/email", {
      email: "bob@example.com",
      password: "test-password-123",
    });
    const bobToken = await connect(bobPage);
    expect((await tool(bobToken, "get_note", { id })).isError).toBe(true);
    const refused = await tool(bobToken, "list_company_members");
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toContain("403");

    const members = await tool(aliceToken, "list_company_members");
    expect(members.content[0]!.text).toContain("bob@example.com");
    expect(members.content[0]!.text).not.toContain("carol@example.com");

    // Removing someone works on their very next call, with the same token.
    await env.DB.prepare(`delete from "member" where "id" = 'm-bob'`).run();
    expect((await mcp(bobToken, "tools/list", {})).status).toBe(403);
  });
});

describe("guessing passwords", () => {
  it("is stopped after a few tries from one address", async () => {
    const page = browser();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const response = await page("/api/auth/sign-in/email", {
        email: "nobody@example.com",
        password: "wrong-password-123",
      });
      statuses.push(response.status);
    }
    expect(statuses.at(-1)).toBe(429);
  });
});
