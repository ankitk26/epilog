import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "./_generated/id";
import media from "./_generated/tables/media";
import { LogStatusSchema, MediaTypeSchema } from "./lib/mediaTypes";
import RequireUser from "./middleware/RequireUser.spec";
import { logFields } from "./tables/logs";

export class LogNotFound extends Schema.TaggedError<LogNotFound>()(
	"LogNotFound",
	{},
) {}

export class MediaNotFound extends Schema.TaggedError<MediaNotFound>()(
	"MediaNotFound",
	{},
) {}

export class InvalidStatus extends Schema.TaggedError<InvalidStatus>()(
	"InvalidStatus",
	{ status: LogStatusSchema, mediaType: MediaTypeSchema },
) {}

export class InvalidPageCount extends Schema.TaggedError<InvalidPageCount>()(
	"InvalidPageCount",
	{},
) {}

// A log joined with its media metadata: either the full media document
// (when a log has no snapshot) or the denormalized display snapshot
// stored on the log itself.
const logMetadata = Schema.Union([
	media.Doc,
	Schema.Struct({
		name: Schema.String,
		image: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
		releaseYear: Schema.Union([Schema.Number, Schema.Null]),
		creator: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
		type: MediaTypeSchema,
		sourceMediaId: Schema.String,
	}),
]);

// A log joined with its media metadata: either the full media document
// (when a log has no snapshot) or the denormalized display snapshot
// stored on the log itself. The seeded pages base rides along — the
// calendar's add dialog prefills "pages read so far" with it for a
// book's first logged day — while the pagesRead position is computed
// from the seed plus the session chain.
export const LogWithMetadata = Schema.Struct({
	...logFields,
	pagesRead: Schema.optional(Schema.Number),
	_id: Id("logs"),
	_creationTime: Schema.Number,
	metadata: logMetadata,
});

export const all = FunctionSpec.publicQuery({
	name: "all",
	returns: () => Schema.Array(LogWithMetadata),
});

export const getLoggedStatuses = FunctionSpec.publicQuery({
	name: "getLoggedStatuses",
	args: () => ({ sourceMediaIds: Schema.Array(Schema.String) }),
	returns: () =>
		Schema.Record(
			Schema.String,
			Schema.Union([
				Schema.Null,
				Schema.Struct({ status: LogStatusSchema, logId: Id("logs") }),
			]),
		),
});

export const getBySourceMediaId = FunctionSpec.publicQuery({
	name: "getBySourceMediaId",
	args: () => ({ sourceMediaId: Schema.String }),
	returns: () => Schema.Union([Schema.Null, LogWithMetadata]),
});

export const add = FunctionSpec.publicMutation({
	name: "add",
	args: () => ({
		media: Schema.Struct({
			name: Schema.String,
			image: Schema.optional(Schema.String),
			releaseYear: Schema.Union([Schema.Number, Schema.Null]),
			creator: Schema.optional(
				Schema.Union([Schema.String, Schema.Null]),
			),
			sourceMediaId: Schema.String,
			type: MediaTypeSchema,
		}),
		status: Schema.optional(LogStatusSchema),
		pageCount: Schema.optional(Schema.Number),
		pagesRead: Schema.optional(Schema.Number),
		episodesWatchedBySeason: Schema.optional(Schema.Array(Schema.Number)),
	}),
	returns: () => Schema.Literals(["Added to library", "Already added"]),
});

export const remove = FunctionSpec.publicMutation({
	name: "remove",
	args: () => ({ logId: Id("logs") }),
	returns: () => Schema.Null,
	error: () => LogNotFound,
});

export const updateStatus = FunctionSpec.publicMutation({
	name: "updateStatus",
	args: () => ({
		logId: Id("logs"),
		status: LogStatusSchema,
		// The client's local date (YYYYMMDD) the update happened on, used
		// for the daily reading log when progress jumps.
		readingSession: Schema.optional(Schema.String),
	}),
	returns: () => Schema.Null,
	error: () => Schema.Union([LogNotFound, MediaNotFound, InvalidStatus]),
});

export const update = FunctionSpec.publicMutation({
	name: "update",
	args: () => ({
		logId: Id("logs"),
		status: LogStatusSchema,
		pageCount: Schema.optional(Schema.Number),
		pagesRead: Schema.optional(Schema.Number),
		episodesWatchedBySeason: Schema.optional(Schema.Array(Schema.Number)),
		customImage: Schema.optional(
			Schema.Union([Schema.String, Schema.Null]),
		),
		// See updateStatus: the client's local date for the daily log.
		readingSession: Schema.optional(Schema.String),
	}),
	// "Behind history": the requested pages read sits below days the
	// calendar already asserts, and only the calendar can settle that.
	returns: () =>
		Schema.Union([Schema.Null, Schema.Literals(["Behind history"])]),
	error: () =>
		Schema.Union([
			LogNotFound,
			MediaNotFound,
			InvalidStatus,
			InvalidPageCount,
		]),
});

export const updateCover = FunctionSpec.publicMutation({
	name: "updateCover",
	args: () => ({
		logId: Id("logs"),
		customImage: Schema.Union([Schema.String, Schema.Null]),
	}),
	returns: () => Schema.Null,
	error: () => LogNotFound,
});

export const bulkUpdateStatus = FunctionSpec.publicMutation({
	name: "bulkUpdateStatus",
	args: () => ({
		logIds: Schema.Array(Id("logs")),
		status: LogStatusSchema,
	}),
	returns: () => Schema.Null,
	error: () => Schema.Union([LogNotFound, MediaNotFound, InvalidStatus]),
});

export const bulkDelete = FunctionSpec.publicMutation({
	name: "bulkDelete",
	args: () => ({ logIds: Schema.Array(Id("logs")) }),
	returns: () => Schema.Null,
	error: () => LogNotFound,
});

export default GroupSpec.make()
	.middleware(RequireUser)
	.addFunction(all)
	.addFunction(getLoggedStatuses)
	.addFunction(getBySourceMediaId)
	.addFunction(add)
	.addFunction(remove)
	.addFunction(updateStatus)
	.addFunction(update)
	.addFunction(updateCover)
	.addFunction(bulkUpdateStatus)
	.addFunction(bulkDelete);
