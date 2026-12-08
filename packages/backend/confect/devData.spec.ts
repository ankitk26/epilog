import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";

// Demo-only scaffolding for testing the reading log: seeds November 2026
// for every user. Remove once real data exists.
export const seedReadingDemo = FunctionSpec.publicMutation({
	name: "seedReadingDemo",
	returns: () => Schema.Literals(["Seeded", "Already seeded"]),
});

export const listUsers = FunctionSpec.publicQuery({
	name: "listUsers",
	returns: () =>
		Schema.Array(
			Schema.Struct({
				authId: Schema.String,
				email: Schema.optional(Schema.String),
			}),
		),
});

export const clearReadingDemo = FunctionSpec.publicMutation({
	name: "clearReadingDemo",
	returns: () => Schema.Literals(["Cleared", "Nothing to clear"]),
});

export default GroupSpec.make()
	.addFunction(seedReadingDemo)
	.addFunction(listUsers)
	.addFunction(clearReadingDemo);
