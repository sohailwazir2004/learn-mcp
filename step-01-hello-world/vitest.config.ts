import { cloudflareTest } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

// Run the tests inside the same runtime Cloudflare uses, with our Worker settings.
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      // Tests only: this version of the test tool includes an older runtime that
      // stops at 2026-08-22. The deployed Worker still uses wrangler.jsonc's date.
      miniflare: { compatibilityDate: "2026-08-22" },
    }),
  ],
});
