// Who is calling. Built from the verified token and the database, never from anything
// the model or the app sends as an argument.

import { env } from "cloudflare:workers";

export type Role = "admin" | "member";

export interface Identity {
  userId: string;
  orgId: string;
  role: Role;
}

// Looked up on every request, so removing or demoting someone works on their next call.
// Returns null if the person is no longer a member of that company.
export async function findIdentity(userId: string, orgId: string): Promise<Identity | null> {
  const row = await env.DB.prepare(
    'select "role" from "member" where "userId" = ?1 and "organizationId" = ?2',
  )
    .bind(userId, orgId)
    .first<{ role: string }>();
  if (!row) return null;
  const roles = row.role.split(",");
  return { userId, orgId, role: roles.includes("admin") || roles.includes("owner") ? "admin" : "member" };
}
