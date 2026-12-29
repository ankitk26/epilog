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

export const ReadingLogEntry = Schema.Struct({
	readingLogId: Id("readingLogs"),
	dbMediaId: Id("media"),
	pages: Schema.Number,
	pagesRead: Schema.Number,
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

export const seedNovemberDemo = FunctionSpec.publicMutation({
	name: "seedNovemberDemo",
	returns: () => Schema.Literals(["Seeded", "Already seeded"]),
});

export const updatePages = FunctionSpec.publicMutation({
	name: "updatePages",
	args: () => ({
		readingLogId: Id("readingLogs"),
		pagesRead: Schema.optional(Schema.Number),
		pages: Schema.optional(Schema.Number),
	}),
	returns: () =>
		Schema.Literals([
			"Session removed",
			"Pages updated",
			"No changes",
			"Position too low",
			"Position too high",
		]),
	error: () => SessionNotFound,
});

export const addSession = FunctionSpec.publicMutation({
	name: "addSession",
	args: () => ({
		dbMediaId: Id("media"),
		eventDate: Schema.String,
		pagesRead: Schema.optional(Schema.Number),
		pages: Schema.optional(Schema.Number),
		pageCount: Schema.optional(Schema.Number),
		localToday: Schema.optional(Schema.String),
	}),
	returns: () =>
		Schema.Literals([
			"Session added",
			"Session removed",
			"Session updated",
			"Book finished",
			"Book updated",
			"Position too low",
			"Position too high",
		]),
	error: () => Schema.Union([InvalidSessionDate, MediaNotFound, LogNotFound]),
});

export default GroupSpec.make()
	.middleware(RequireUser)
	.addFunction(getAll)
	.addFunction(seedNovemberDemo)
	.addFunction(updatePages)
	.addFunction(addSession);
