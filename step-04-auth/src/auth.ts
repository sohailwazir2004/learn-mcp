// The sign-in server (Better Auth) on top of the D1 database.

import { betterAuth } from "better-auth";
import { env } from "cloudflare:workers";
import { authOptions } from "./auth-options.ts";

// Built again for each request: nothing about one request is kept for the next.
export function createAuth() {
  const options = authOptions({
    database: env.DB,
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
  });
  return betterAuth({
    ...options,
    databaseHooks: {
      session: {
        create: {
          // At sign-in: make sure the person has a company, and pick it if there is
          // only one. With several, they choose on the /select-company page.
          before: async (session, context) => {
            if (!context) return;
            const db = context.context.adapter;
            const memberships = await db.findMany<{ organizationId: string }>({
              model: "member",
              where: [{ field: "userId", value: session.userId }],
              limit: 2,
            });
            if (memberships.length > 1) return;
            const orgId =
              memberships[0]?.organizationId ?? (await createPersonalCompany(db, session.userId));
            return { data: { ...session, activeOrganizationId: orgId } };
          },
        },
      },
    },
  });
}

type Adapter = Awaited<ReturnType<typeof betterAuth>["$context"]>["adapter"];

async function createPersonalCompany(db: Adapter, userId: string): Promise<string> {
  const organization = await db.create<Record<string, unknown>, { id: string }>({
    model: "organization",
    // The slug must be unique, so it is built from the user's own id.
    data: { name: "Personal company", slug: `personal-${userId}`.toLowerCase(), createdAt: new Date() },
  });
  await db.create({
    model: "member",
    data: { organizationId: organization.id, userId, role: "admin", createdAt: new Date() },
  });
  return organization.id;
}
