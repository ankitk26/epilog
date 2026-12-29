import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { MediaTypeSchema } from "../lib/mediaTypes";

export default Table.make(() =>
	Schema.Struct({
		email: Schema.String,
		authId: Schema.String,
		mediaTypes: Schema.optional(Schema.Array(MediaTypeSchema)),
		defaultMediaType: Schema.optional(MediaTypeSchema),
	}),
).index("by_auth_id", ["authId"]);
