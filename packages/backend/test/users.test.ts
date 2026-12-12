import { describe, it } from "@effect/vitest";
import { assertFailure, assertEquals } from "@effect/vitest/utils";
import * as Effect from "effect/Effect";
import refs from "../confect/_generated/refs";
import { NotSignedIn } from "../confect/middleware/RequireUser.spec";
import { EmptyMediaTypes } from "../confect/users.spec";
import { asUser, seedUser, USER_A_AUTH_ID } from "./helpers";
import * as TestConfect from "./TestConfect";

describe("users", () => {
	it.effect("fails with NotSignedIn without an identity", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;

			const result = yield* c
				.query(refs.public.users.me, {})
				.pipe(Effect.result);

			assertFailure(result, new NotSignedIn());
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("returns all media types by default", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const me = yield* asUser(c, USER_A_AUTH_ID).query(
				refs.public.users.me,
				{},
			);

			assertEquals(me.email, `${USER_A_AUTH_ID}@example.com`);
			assertEquals(me.mediaTypes, [
				"movie",
				"tv",
				"anime",
				"book",
				"manga",
			]);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updateMediaTypes dedupes and preserves canonical order", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			const result = yield* asUserA.mutation(
				refs.public.users.updateMediaTypes,
				{
					mediaTypes: ["manga", "movie", "manga", "book"],
				},
			);
			assertEquals(result, null);

			const me = yield* asUserA.query(refs.public.users.me, {});
			assertEquals(me.mediaTypes, ["movie", "book", "manga"]);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect(
		"updateMediaTypes fails with EmptyMediaTypes for an empty list",
		() =>
			Effect.gen(function* () {
				const c = yield* TestConfect.TestConfect;
				yield* seedUser(c, USER_A_AUTH_ID);

				const result = yield* asUser(c, USER_A_AUTH_ID)
					.mutation(refs.public.users.updateMediaTypes, {
						mediaTypes: [],
					})
					.pipe(Effect.result);

				assertFailure(result, new EmptyMediaTypes());
			}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updateDefaultMediaType persists the choice", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			// Unset until the user picks a default.
			const before = yield* asUserA.query(refs.public.users.me, {});
			assertEquals(before.defaultMediaType, undefined);

			const result = yield* asUserA.mutation(
				refs.public.users.updateDefaultMediaType,
				{ mediaType: "book" },
			);
			assertEquals(result, null);

			const me = yield* asUserA.query(refs.public.users.me, {});
			assertEquals(me.defaultMediaType, "book");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("fails with NotSignedIn when identity has no users doc", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			// A second identity exists but has no users doc seeded.

			const result = yield* asUser(c, "user-b")
				.query(refs.public.users.me, {})
				.pipe(Effect.result);

			assertFailure(result, new NotSignedIn());
		}).pipe(Effect.provide(TestConfect.layer)),
	);
});
