import path from "node:path";
import { fileURLToPath } from "node:url";
import { sentryTanstackStart } from "@sentry/tanstackstart-react/vite";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { lazyPlugins } from "vite-plus";

const here = path.dirname(fileURLToPath(import.meta.url));

const sentryBuildOptions =
	process.env.SENTRY_ORG &&
	process.env.SENTRY_PROJECT &&
	process.env.SENTRY_AUTH_TOKEN
		? {
				org: process.env.SENTRY_ORG,
				project: process.env.SENTRY_PROJECT,
				authToken: process.env.SENTRY_AUTH_TOKEN,
			}
		: {};

const sentryEnabled = Boolean(
	process.env.VITE_SENTRY_DSN ||
	process.env.SENTRY_AUTH_TOKEN ||
	process.env.SENTRY_ORG,
);

export default defineConfig({
	server: {
		port: 3000,
	},
	resolve: {
		tsconfigPaths: true,
		alias: {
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
		viteReact({ compiler: true }),
		...(sentryEnabled ? [sentryTanstackStart(sentryBuildOptions)] : []),
	]),
	ssr: {
		noExternal: ["@convex-dev/better-auth"],
	},
});
