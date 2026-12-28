// vp migrate: merged .oxlintrc.json (609eb5a054b4046a2ab59da193deca45).
import { defineConfig } from "vite-plus";

export default defineConfig({
	fmt: {
		ignorePatterns: [
			"pnpm-lock.yaml",
			"packages/backend/convex/*.ts",
			"!packages/backend/convex/convex.config.ts",
			"packages/backend/convex/_generated/*",
			"packages/backend/confect/_generated/*",
			"apps/web/src/routeTree.gen.ts",
		],
		useTabs: true,
		tabWidth: 4,
		printWidth: 80,
		sortImports: {
			newlinesBetween: false,
		},
		sortTailwindcss: {
			stylesheet: "./apps/web/src/styles/app.css",
			functions: ["clsx", "cn"],
		},
	},
	lint: {
		plugins: ["typescript", "unicorn", "oxc"],
		ignorePatterns: [
			".agent/**",
			".agents/**",
			".claude/**",
			".codex/**",
			".continue/**",
			".cursor/**",
			".gemini/**",
			".opencode/**",
			".pi/**",
			".roo/**",
			".windsurf/**",
			"tools/oxlint/anti-slop/**",
			"packages/backend/confect/_generated/**",
			"packages/backend/convex/_generated/**",
			"packages/backend/convex/**/_generated/**",
			"packages/backend/convex/*.ts",
			"!packages/backend/convex/convex.config.ts",
			"apps/web/src/routeTree.gen.ts",
		],
		jsPlugins: [
			{
				name: "anti-slop",
				specifier: "./tools/oxlint/anti-slop/index.ts",
			},
			{
				name: "vite-plus",
				specifier: "vite-plus/oxlint-plugin",
			},
		],
		categories: {
			correctness: "error",
		},
		rules: {
			"anti-slop/no-chained-type-assertions": "error",
			"anti-slop/no-conditional-empty-object-spread": "error",
			"anti-slop/no-known-value-widening": "error",
			"anti-slop/no-module-mocking": "error",
			"anti-slop/no-object-parameters": "error",
			"anti-slop/no-reflect-apply": "error",
			"anti-slop/no-reflect-get": "error",
			"anti-slop/no-runtime-typeof": "error",
			"anti-slop/no-shape-in-symbol-names": "error",
			"anti-slop/no-unknown-parameters": "error",
			"anti-slop/no-unknown-returns": "error",
			"anti-slop/no-unknown-type-aliases": "error",
			"anti-slop/no-unsafe-dictionary-type": "error",
			"anti-slop/no-widen-then-assert": "error",
			"anti-slop/require-safety-comment-for-type-assertion": "error",
			"vite-plus/prefer-vite-plus-imports": "error",
		},
		env: {
			builtin: true,
		},
		options: {
			typeAware: true,
			typeCheck: true,
		},
	},
	test: {
		// Root-level vp test covers both packages. Confect's *.spec.ts
		// modules are function specs, not tests — each package's own
		// vitest config scopes its real tests when run directly.
		include: [
			"apps/web/src/**/*.test.ts",
			"packages/backend/test/**/*.test.ts",
		],
	},
	staged: {
		// Pre-commit: fix format/lint issues in staged files in place
		// (lint-staged re-adds the fixed files to the commit) and run
		// lint + type checks on them. Unfixable errors abort the commit.
		"*": "vp check --fix",
	},
});
