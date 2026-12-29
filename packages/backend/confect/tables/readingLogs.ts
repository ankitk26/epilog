import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "../_generated/id";

export default Table.make(() =>
	Schema.Struct({
		userId: Id("users"),
		dbMediaId: Id("media"),
		eventDate: Schema.String,
		pagesRead: Schema.Number,
		pages: Schema.optional(Schema.Number),
		updatedAt: Schema.Number,
	}),
)
	.index("by_user_and_eventDate", ["userId", "eventDate"])
	.index("by_user_and_mediaId_and_eventDate", [
		"userId",
		"dbMediaId",
		"eventDate",
	]);
