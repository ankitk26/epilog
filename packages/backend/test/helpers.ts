import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Id } from "../confect/_generated/id";
import { DatabaseReader, DatabaseWriter } from "../confect/_generated/services";
import type * as TestConfect from "./TestConfect";

export type Client = typeof TestConfect.TestConfect.Service;

export const USER_A_AUTH_ID = "user-a";
export const USER_B_AUTH_ID = "user-b";

/** Inserts a users doc whose authId matches a test identity's subject. */
export const seedUser = (
	c: Client,
	authId: string,
	email = `${authId}@example.com`,
) =>
	c.run(
		Effect.gen(function* () {
			const writer = yield* DatabaseWriter;

			return yield* writer.table("users").insert({ email, authId });
		}),
		Id("users"),
	);

/** A client clone whose calls run under the given identity. */
export const asUser = (c: Client, authId: string) =>
	c.withIdentity({
		subject: authId,
		tokenIdentifier: `https://example.com|${authId}`,
		email: `${authId}@example.com`,
	});

/** Number of documents in the media table. */
export const countMedia = (c: Client) =>
	c.run(
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;

			const docs = yield* reader
				.table("media")
				.index("by_creation_time")
				.collect();
			return docs.length;
		}),
		Schema.Number,
	);
