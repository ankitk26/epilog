import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		// Only pick up real test files here. Confect's confect/*.spec.ts
		// modules are function specs, not tests, and vitest would otherwise
		// treat the .spec.ts suffix as test files.
		include: ["test/**/*.test.ts"],
	},
});
