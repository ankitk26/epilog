import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "../_generated/id";

export default Table.make(() =>
	Schema.Struct({
		userId: Id("users"),
		dbMediaId: Id("media"),
		eventDate: Schema.String,
	}),
).index("by_user_and_mediaId_and_eventDate", [
	"userId",
	"dbMediaId",
	"eventDate",
]);
