import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";
import { MediaTypeSchema } from "./lib/mediaTypes";
import RequireUser from "./middleware/RequireUser.spec";

export class EmptyMediaTypes extends Schema.TaggedError<EmptyMediaTypes>()(
	"EmptyMediaTypes",
	{},
) {}

const me = FunctionSpec.publicQuery({
	name: "me",
	returns: () =>
		Schema.Struct({
			email: Schema.String,
			mediaTypes: Schema.Array(MediaTypeSchema),
			defaultMediaType: Schema.optional(MediaTypeSchema),
		}),
});

export const updateMediaTypes = FunctionSpec.publicMutation({
	name: "updateMediaTypes",
	args: () => ({ mediaTypes: Schema.Array(MediaTypeSchema) }),
	returns: () => Schema.Null,
	error: () => EmptyMediaTypes,
});

export const updateDefaultMediaType = FunctionSpec.publicMutation({
	name: "updateDefaultMediaType",
	args: () => ({ mediaType: MediaTypeSchema }),
	returns: () => Schema.Null,
});

export default GroupSpec.make()
	.middleware(RequireUser)
	.addFunction(me)
	.addFunction(updateMediaTypes)
	.addFunction(updateDefaultMediaType);
