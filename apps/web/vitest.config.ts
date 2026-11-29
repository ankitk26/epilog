import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	resolve: {
		alias: {
			"@": path.resolve(here, "./src"),
			"@backend": path.resolve(
				here,
				"../../packages/backend/confect/lib",
			),
			"@convex": path.resolve(here, "../../packages/backend/convex"),
		},
	},
	test: {
		environment: "node",
	},
});
