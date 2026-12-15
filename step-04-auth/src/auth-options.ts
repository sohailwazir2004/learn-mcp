// The sign-in setup, kept free of Cloudflare imports so that
// scripts/generate-schema.mjs can build the database tables from the same options.

import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import type { BetterAuthOptions } from "better-auth";
import { jwt, organization } from "better-auth/plugins";
import { fetchClientMetadata } from "./client-metadata-fetch.ts";

// The claim in an access token that says which company the person connected with.
export const ORG_CLAIM = "stockroom_org_id";

export interface AuthSettings {
  database: NonNullable<BetterAuthOptions["database"]>;
  baseURL: string;
  secret: string;
}

export function authOptions({ database, baseURL, secret }: AuthSettings) {
  return {
    database,
    baseURL,
    secret,
    emailAndPassword: { enabled: true, minPasswordLength: 10 },
    // Count sign-in attempts in D1, because a Worker's memory is not shared.
    rateLimit: { enabled: true, storage: "database" as const },
    // Cloudflare sets this header itself, so a visitor cannot fake their address.
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    plugins: [
      // Signs access tokens, so /mcp can check them without a database lookup.
      jwt(),
      // Companies and roles. Whoever creates a company is its admin.
      organization({ creatorRole: "admin" }),
      // Makes this server the OAuth sign-in server for /mcp.
      mcp({
        loginPage: "/login",
        consentPage: "/consent",
        // Tokens are only valid for this one address.
        resource: `${baseURL}/mcp`,
        // Older way for an app to introduce itself. Kept only as a fallback.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        // The company is chosen at connect time and written into the token.
        postLogin: {
          page: "/select-company",
          shouldRedirect: ({ session }) => !session.activeOrganizationId,
          consentReferenceId: ({ session }) => {
            const orgId = session.activeOrganizationId;
            if (typeof orgId !== "string" || !orgId) {
              throw new Error("Choose a company before connecting.");
            }
            return orgId;
          },
        },
        customAccessTokenClaims: ({ referenceId }) =>
          referenceId ? { [ORG_CLAIM]: referenceId } : {},
      }),
      // Newer way: the app's id is a web address that describes the app.
      cimd({
        fetchClientMetadataResource: fetchClientMetadata,
        metadataProfile: "mcp-2026-07-28",
      }),
    ],
  } satisfies BetterAuthOptions;
}
