import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { MediaTypeSchema } from "../lib/mediaTypes";

export default Table.make(() =>
	Schema.Struct({
		email: Schema.String,
		authId: Schema.String,
		// Which media types the user tracks. When omitted, all types are shown.
		mediaTypes: Schema.optional(Schema.Array(MediaTypeSchema)),
	}),
).index("by_auth_id", ["authId"]);
