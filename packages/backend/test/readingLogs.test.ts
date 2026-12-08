import { describe, it } from "@effect/vitest";
import { assertFailure, assertEquals } from "@effect/vitest/utils";
import * as Effect from "effect/Effect";
import refs from "../confect/_generated/refs";
import { NotSignedIn } from "../confect/middleware/RequireUser.spec";
import { asUser, seedUser, USER_A_AUTH_ID, USER_B_AUTH_ID } from "./helpers";
import * as TestConfect from "./TestConfect";

const bookMedia = {
	name: "The Hobbit",
	releaseYear: 1937,
	sourceMediaId: "openlibrary:OL123",
	type: "book" as const,
};

// The UTC day key recordReadingSession writes today, in YYYYMMDD shape.
const todayKey = () => {
	const now = new Date();
	return `${now.getUTCFullYear().toString().padStart(4, "0")}${(
		now.getUTCMonth() + 1
	)
		.toString()
		.padStart(2, "0")}${now.getUTCDate().toString().padStart(2, "0")}`;
};

describe("readingLogs", () => {
	it.effect("fails with NotSignedIn without an identity", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;

			const result = yield* c
				.query(refs.public.readingLogs.getAll, {})
				.pipe(Effect.result);

			assertFailure(result, new NotSignedIn());
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("update records a session for the page delta", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 50,
			});

			// Nothing recorded by add itself: only progress jumps log sessions.
			let groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 0);

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 80,
			});

			groups = yield* asUserA.query(refs.public.readingLogs.getAll, {});
			assertEquals(groups.length, 1);

			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");

			assertEquals(entries.length, 1);
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 30);
			assertEquals(entry.name, "The Hobbit");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("same-day updates accumulate into one session", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 20,
			});
			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 35,
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");

			// 20 then a jump to 35: the deltas sum, never the totals.
			assertEquals(entries.length, 1);
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 35);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("shrinking pages read records nothing", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 100,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 40,
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("finishing a book records the remaining pages", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 100,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.updateStatus, {
				logId: log._id,
				status: "finished",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 200);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("remove clears the book's sessions", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 25,
			});

			let groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 1);

			yield* asUserA.mutation(refs.public.logs.remove, {
				logId: log._id,
			});

			groups = yield* asUserA.query(refs.public.readingLogs.getAll, {});
			assertEquals(groups.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("getAll resolves the log's custom cover", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 10,
			});
			yield* asUserA.mutation(refs.public.logs.updateCover, {
				logId: log._id,
				customImage: "https://example.com/favorite-cover.jpg",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.image, "https://example.com/favorite-cover.jpg");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("sessions from other users are invisible", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			yield* seedUser(c, USER_B_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			const asUserB = asUser(c, USER_B_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 10,
			});

			const groupsB = yield* asUserB.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groupsB.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);
});
