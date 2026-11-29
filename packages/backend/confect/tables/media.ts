import { Table } from "@confect/core";
import * as Schema from "effect/Schema";
import { MediaTypeSchema } from "../lib/mediaTypes";

export const mediaFields = {
	name: Schema.String,
	image: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	releaseYear: Schema.Union([Schema.Number, Schema.Null]),
	creator: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	sourceMediaId: Schema.String,
	type: MediaTypeSchema,
};

export default Table.make(() => Schema.Struct(mediaFields)).index(
	"by_sourceId",
	["sourceMediaId"],
);
