import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Run the tests inside the same runtime Cloudflare uses, with our Worker settings.
export default defineConfig(async () => {
  const migrations = await readD1Migrations("migrations");
  return {
    plugins: [
      cloudflareTest({
        config: true,
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            BETTER_AUTH_URL: "http://localhost:5173",
            BETTER_AUTH_SECRET: "a-made-up-secret-used-only-by-the-tests-000",
          },
        },
      }),
    ],
  };
});
