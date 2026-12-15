// The front door: sign-in pages, the sign-in server, and the protected /mcp address.

import { requireMcpAuth } from "@better-auth/mcp";
import { env } from "cloudflare:workers";
import { createAuth } from "./auth";
import { ORG_CLAIM } from "./auth-options";
import { findIdentity } from "./identity";
import { serveMcp } from "./mcp";
import { authPage } from "./pages";

export default {
  async fetch(request, _env, ctx) {
    const { pathname } = new URL(request.url);
    const page = request.method === "GET" ? authPage(pathname) : null;
    if (page) return page;

    if (pathname === "/mcp") {
      // No valid token means 401, with the address where the app can learn to sign in.
      return requireMcpAuth(createAuth(), async (authorized, claims) => {
        const orgId = claims[ORG_CLAIM];
        const identity =
          typeof claims.sub === "string" && typeof orgId === "string"
            ? await findIdentity(claims.sub, orgId)
            : null;
        if (!identity) {
          return Response.json(
            { error: "You are no longer a member of this company." },
            { status: 403 },
          );
        }
        return serveMcp(authorized, identity, ctx);
      }, { resource: `${env.BETTER_AUTH_URL}/mcp`, issuer: `${env.BETTER_AUTH_URL}/api/auth` })(request);
    }

    if (pathname.startsWith("/api/auth/") || pathname.startsWith("/.well-known/")) {
      return createAuth().handler(request);
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
