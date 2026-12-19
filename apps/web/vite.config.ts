import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { lazyPlugins } from "vite-plus";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	server: {
		port: 3000,
	},
	resolve: {
		tsconfigPaths: true,
		alias: {
			// The nitro module runner does not apply tsconfig paths, so the
			// shared backend helpers need an explicit alias.
			"@backend": path.resolve(
				here,
				"../../packages/backend/confect/lib",
			),
		},
	},
	plugins: lazyPlugins(() => [
		tailwindcss(),
		tanstackStart(),
		nitro(),
		// Native (Rust) React Compiler — the Babel path is legacy under Vite 8.
		viteReact({ compiler: true }),
	]),
	ssr: {
		noExternal: ["@convex-dev/better-auth"],
	},
});
