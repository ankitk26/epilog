import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "../_generated/id";

// One row per user, book, and day: the pages read that day. Written by
// logs.update / updateStatus whenever a book's page progress increases,
// so the reading-log calendar can replay a month day by day.
export default Table.make(() =>
	Schema.Struct({
		userId: Id("users"),
		dbMediaId: Id("media"),
		// Normalized YYYYMMDD date key, matching movieEvents.eventDate.
		eventDate: Schema.String,
		// The position the user asserted for this day: the pages read up to
		// and including it, seed included. A day's own pages derive from
		// the previous day's position, so the calendar and the library
		// dialog share one history.
		pagesRead: Schema.Number,
		// Physical pages read that day, recorded when an entry is made by
		// day count — a re-read can outrun the position, so the calendar
		// shows this when present while totals keep following the
		// position.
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
