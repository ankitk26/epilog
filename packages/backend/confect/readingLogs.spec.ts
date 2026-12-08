import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "./_generated/id";
import RequireUser from "./middleware/RequireUser.spec";

// One day's reading entry: the book's display fields plus the pages
// read on that date.
export const ReadingLogEntry = Schema.Struct({
	readingLogId: Id("readingLogs"),
	pages: Schema.Number,
	name: Schema.String,
	image: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	creator: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	eventDate: Schema.String,
});

export type ReadingLogEntry = typeof ReadingLogEntry.Type;

export const getAll = FunctionSpec.publicQuery({
	name: "getAll",
	returns: () =>
		Schema.Array(
			Schema.Record(Schema.String, Schema.Array(ReadingLogEntry)),
		),
});

// Demo-only: fills November 2026 with a believable month of reading so
// the log view can be tried without history. Remove once real data exists.
export const seedNovemberDemo = FunctionSpec.publicMutation({
	name: "seedNovemberDemo",
	returns: () => Schema.Literals(["Seeded", "Already seeded"]),
});

export default GroupSpec.make()
	.middleware(RequireUser)
	.addFunction(getAll)
	.addFunction(seedNovemberDemo);
