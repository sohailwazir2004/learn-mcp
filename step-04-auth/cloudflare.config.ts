import { bindings, defineConfig } from "cf/config";

// mode is "development" for `cf dev` and "production" for `cf deploy`.
export default defineConfig(({ mode }) => ({
	worker: {
		name: "learn-mcp-step-04",
		compatibilityDate: "2026-12-14",
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
		},
		env: {
			// Step 4 has its own notes store and sign-in database. Ids are not secrets.
			NOTES: bindings.kv({
				id: "190fd05a83014f198397766372b9ec57",
			}),
			// The address people reach this Worker on. Sign-in tokens are tied to it.
			BETTER_AUTH_URL: bindings.text(
				mode === "development"
					? "http://localhost:5173"
					: "https://learn-mcp-step-04.sohailwazir2004.workers.dev",
			),
			// A secret: never written here. Set it with cf workers secrets update.
			BETTER_AUTH_SECRET: bindings.secret(),
			DB: bindings.d1({
				name: "learn-mcp-step-04-auth",
				id: "a0ba903d-6601-4dfa-afa1-40cda3545d7f",
			}),
		},
	},
}));
