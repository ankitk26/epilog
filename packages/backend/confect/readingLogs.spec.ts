import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "./_generated/id";
import RequireUser from "./middleware/RequireUser.spec";

export class SessionNotFound extends Schema.TaggedError<SessionNotFound>()(
	"SessionNotFound",
	{},
) {}

export class InvalidSessionDate extends Schema.TaggedError<InvalidSessionDate>()(
	"InvalidSessionDate",
	{ eventDate: Schema.String },
) {}

export class MediaNotFound extends Schema.TaggedError<MediaNotFound>()(
	"MediaNotFound",
	{},
) {}

export class LogNotFound extends Schema.TaggedError<LogNotFound>()(
	"LogNotFound",
	{},
) {}

// One day's reading entry: the book's display fields plus the pages
// read on that date.
export const ReadingLogEntry = Schema.Struct({
	readingLogId: Id("readingLogs"),
	dbMediaId: Id("media"),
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

export const updatePages = FunctionSpec.publicMutation({
	name: "updatePages",
	args: () => ({
		readingLogId: Id("readingLogs"),
		pages: Schema.Number,
	}),
	returns: () =>
		Schema.Literals(["Session removed", "Pages updated", "No changes"]),
	error: () => SessionNotFound,
});

// Backfills a forgotten day: pages read for one book on one date. The
// book must sit in the user's library; a finished one can only be
// backfilled for a day before the client's local date. An optional
// pageCount stores the book's total pages alongside the session, and an
// optional localToday (the client's local date) guards against logging
// into the future without trusting the server clock. A session that
// already exists for the book and date takes the new page count.
export const addSession = FunctionSpec.publicMutation({
	name: "addSession",
	args: () => ({
		dbMediaId: Id("media"),
		eventDate: Schema.String,
		pages: Schema.Number,
		pageCount: Schema.optional(Schema.Number),
		localToday: Schema.optional(Schema.String),
	}),
	returns: () =>
		Schema.Literals([
			"Session added",
			"Session removed",
			"Session updated",
			"Already logged",
			"Book finished",
			"Book updated",
		]),
	error: () => Schema.Union([InvalidSessionDate, MediaNotFound, LogNotFound]),
});

export default GroupSpec.make()
	.middleware(RequireUser)
	.addFunction(getAll)
	.addFunction(seedNovemberDemo)
	.addFunction(updatePages)
	.addFunction(addSession);
