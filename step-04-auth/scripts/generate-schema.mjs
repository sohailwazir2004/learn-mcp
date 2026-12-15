// Writes migrations/0001_auth.sql from the sign-in options. Run: npm run schema
import { writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { getMigrations } from "better-auth/db/migration";
import { authOptions } from "../src/auth-options.ts";

const options = authOptions({
  database: new DatabaseSync(":memory:"),
  baseURL: "http://localhost:5173",
  secret: "only-used-to-generate-the-table-definitions",
});
const { compileMigrations } = await getMigrations(options);
writeFileSync("migrations/0001_auth.sql", `${await compileMigrations()}\n`);
console.log("Wrote migrations/0001_auth.sql");
