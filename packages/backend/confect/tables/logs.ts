import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "../_generated/id";
import { LogStatusSchema, MediaTypeSchema } from "../lib/mediaTypes";

export const logFields = {
	userId: Id("users"),
	dbMediaId: Id("media"),
	// Status values are type-specific and validated at the API layer:
	//   book      : interested | tbr | reading | paused | finished | dnf
	//   manga     : tbr | reading | paused | finished | dnf
	//   movie     : watchlist | watching | paused | watched
	//   tv/anime  : plan_to_watch | watching | paused | waiting | completed | dropped
	status: LogStatusSchema,
	updatedTime: Schema.Number,
	pageCount: Schema.optional(Schema.Number),
	// Pages read before tracking started, seeded through the dialog when
	// a book is added. The dialog's position is never stored — it is
	// computed from this seed plus the calendar session chain, so the
	// library and the reading log cannot disagree.
	seededPagesRead: Schema.optional(Schema.Number),
	// Episodes watched per season for progress-tracking tv logs, aligned
	// with the season list fetched from TMDB (index i = season i+1).
	// Written through the log dialog like a book's page counts.
	episodesWatchedBySeason: Schema.optional(Schema.Array(Schema.Number)),
	// User-selected edition cover. Falls back to media.image when null.
	customImage: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	// Denormalized display snapshot of the media this log points to. Keeps
	// library queries (logs.all) a single indexed scan instead of one
	// db.get per log. Written at log creation and refreshed when media is
	// merged.
	mediaName: Schema.optional(Schema.String),
	mediaImage: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	mediaReleaseYear: Schema.optional(
		Schema.Union([Schema.Number, Schema.Null]),
	),
	mediaCreator: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	mediaType: Schema.optional(MediaTypeSchema),
	mediaSourceMediaId: Schema.optional(Schema.String),
};

export default Table.make(() => Schema.Struct(logFields))
	.index("by_media_and_status", ["dbMediaId", "status"])
	.index("by_user_and_mediaId", ["userId", "dbMediaId"])
	.index("by_user_and_updated_time", ["userId", "updatedTime"])
	.index("by_user_and_source_media_id", ["userId", "mediaSourceMediaId"]);
