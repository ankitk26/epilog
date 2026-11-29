import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";
import { Id } from "./_generated/id";
import { MediaTypeSchema } from "./lib/mediaTypes";
import RequireUser from "./middleware/RequireUser.spec";

export class EventNotFound extends Schema.TaggedError<EventNotFound>()(
	"EventNotFound",
	{},
) {}

export class InvalidEventDate extends Schema.TaggedError<InvalidEventDate>()(
	"InvalidEventDate",
	{ eventDate: Schema.String },
) {}

// A calendar entry: the media doc's display fields plus the movie event
// reference and its normalized YYYYMMDD date.
export const CalendarMovieEvent = Schema.Struct({
	_id: Id("media"),
	_creationTime: Schema.Number,
	name: Schema.String,
	image: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
	releaseYear: Schema.Union([Schema.Number, Schema.Null]),
	sourceMediaId: Schema.String,
	type: MediaTypeSchema,
	movieEventId: Id("movieEvents"),
	eventDate: Schema.String,
});

export type CalendarMovieEvent = typeof CalendarMovieEvent.Type;

export const add = FunctionSpec.publicMutation({
	name: "add",
	args: () => ({
		media: Schema.Struct({
			name: Schema.String,
			image: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
			releaseYear: Schema.Union([Schema.Number, Schema.Null]),
			creator: Schema.optional(
				Schema.Union([Schema.String, Schema.Null]),
			),
			sourceMediaId: Schema.String,
		}),
		eventDate: Schema.String,
	}),
	returns: () => Schema.Literals(["Event added", "Already added"]),
	error: () => InvalidEventDate,
});

export const updateEventDate = FunctionSpec.publicMutation({
	name: "updateEventDate",
	args: () => ({
		movieEventId: Id("movieEvents"),
		eventDate: Schema.String,
	}),
	returns: () =>
		Schema.Literals(["Event date updated", "Already added", "No changes"]),
	error: () => Schema.Union([EventNotFound, InvalidEventDate]),
});

export const remove = FunctionSpec.publicMutation({
	name: "remove",
	args: () => ({ movieEventId: Id("movieEvents") }),
	returns: () => Schema.Literals(["Event deleted"]),
	error: () => EventNotFound,
});

export const getAll = FunctionSpec.publicQuery({
	name: "getAll",
	returns: () =>
		Schema.Array(
			Schema.Record(Schema.String, Schema.Array(CalendarMovieEvent)),
		),
});

export default GroupSpec.make()
	.middleware(RequireUser)
	.addFunction(add)
	.addFunction(updateEventDate)
	.addFunction(remove)
	.addFunction(getAll);
