import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { MediaTypeSchema } from "../lib/mediaTypes";

export default Table.make(() =>
	Schema.Struct({
		email: Schema.String,
		authId: Schema.String,
		// Which media types the user tracks. When omitted, all types are shown.
		mediaTypes: Schema.optional(Schema.Array(MediaTypeSchema)),
		// The media type the library opens with. When omitted, the client
		// falls back to its own global default.
		defaultMediaType: Schema.optional(MediaTypeSchema),
	}),
).index("by_auth_id", ["authId"]);
