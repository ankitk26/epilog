import { TestConfect as TestConfect_ } from "@confect/test";
import convexSchema from "../confect/_generated/convexSchema";
import confectSchema from "../confect/_generated/schema";

export const TestConfect = TestConfect_.TestConfect<typeof confectSchema>();

/**
 * Module registry mirroring `import.meta.glob("../convex/**\/*.*s")`. Keys
 * are glob-style paths relative to this file; convex-test derives the
 * functions root from the `_generated` entry.
 */
const modules = {
	"../convex/_generated/api.js": () => import("../convex/_generated/api.js"),
	"../convex/_generated/server.js": () =>
		import("../convex/_generated/server.js"),
	"../convex/betterAuth.ts": () => import("../convex/betterAuth.ts"),
	"../convex/devData.ts": () => import("../convex/devData.ts"),
	"../convex/http.ts": () => import("../convex/http.ts"),
	"../convex/logs.ts": () => import("../convex/logs.ts"),
	"../convex/movieEvents.ts": () => import("../convex/movieEvents.ts"),
	"../convex/readingLogs.ts": () => import("../convex/readingLogs.ts"),
	"../convex/schema.ts": () => import("../convex/schema.ts"),
	"../convex/users.ts": () => import("../convex/users.ts"),
} satisfies Record<string, () => Promise<any>>;

export const layer = TestConfect_.layer(confectSchema, convexSchema, modules);
