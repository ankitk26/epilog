import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import databaseSchema from "./_generated/schema";
import { DatabaseWriter } from "./_generated/services";
import { mediaTypes } from "./lib/mediaStatuses";
import RequireUserImpl from "./middleware/RequireUser.impl";
import { CurrentUser } from "./middleware/RequireUser.spec";
import users, { EmptyMediaTypes } from "./users.spec";

const me = FunctionImpl.make(databaseSchema, users, "me", () =>
	Effect.gen(function* () {
		const { user } = yield* CurrentUser;

		const enabled = user.mediaTypes
			? mediaTypes.filter((type) => user.mediaTypes?.includes(type))
			: [...mediaTypes];

		return {
			email: user.email,
			mediaTypes: [...enabled],
			defaultMediaType: user.defaultMediaType,
		};
	}),
);

const updateMediaTypes = FunctionImpl.make(
	databaseSchema,
	users,
	"updateMediaTypes",
	({ mediaTypes: requested }) =>
		Effect.gen(function* () {
			const { user } = yield* CurrentUser;
			const writer = yield* DatabaseWriter;

			if (requested.length === 0) {
				return yield* new EmptyMediaTypes();
			}

			// Dedupe while preserving the canonical media type order.
			const nextMediaTypes = mediaTypes.filter((type) =>
				requested.includes(type),
			);

			yield* writer
				.table("users")
				.patch(user._id, {
					mediaTypes: [...nextMediaTypes],
				})
				.pipe(Effect.orDie);

			return null;
		}),
);

const updateDefaultMediaType = FunctionImpl.make(
	databaseSchema,
	users,
	"updateDefaultMediaType",
	({ mediaType }) =>
		Effect.gen(function* () {
			const { user } = yield* CurrentUser;
			const writer = yield* DatabaseWriter;

			yield* writer
				.table("users")
				.patch(user._id, { defaultMediaType: mediaType })
				.pipe(Effect.orDie);

			return null;
		}),
);

export default GroupImpl.make(databaseSchema, users).pipe(
	Layer.provide(RequireUserImpl),
	Layer.provide(me),
	Layer.provide(updateMediaTypes),
	Layer.provide(updateDefaultMediaType),
	GroupImpl.finalize,
);
