import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "../_generated/id";
import { LogStatusSchema, MediaTypeSchema } from "../lib/mediaTypes";

export const logFields = {
	userId: Id("users"),
	dbMediaId: Id("media"),
	status: LogStatusSchema,
	updatedTime: Schema.Number,
	pageCount: Schema.optional(Schema.Number),
	seededPagesRead: Schema.optional(Schema.Number),
	episodesWatchedBySeason: Schema.optional(Schema.Array(Schema.Number)),
	customImage: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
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
