import { describe, it } from "@effect/vitest";
import { assertFailure, assertEquals } from "@effect/vitest/utils";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import refs from "../confect/_generated/refs";
import { DatabaseReader, DatabaseWriter } from "../confect/_generated/services";
import {
	InvalidPageCount,
	InvalidStatus,
	LogNotFound,
} from "../confect/logs.spec";
import { NotSignedIn } from "../confect/middleware/RequireUser.spec";
import {
	asUser,
	countMedia,
	seedUser,
	USER_A_AUTH_ID,
	USER_B_AUTH_ID,
} from "./helpers";
import * as TestConfect from "./TestConfect";

const bookMedia = {
	name: "The Hobbit",
	releaseYear: 1937,
	sourceMediaId: "openlibrary:OL123",
	type: "book" as const,
};

const tvMedia = {
	name: "Severance",
	releaseYear: 2022,
	sourceMediaId: "tmdb:tv:95396",
	type: "tv" as const,
};

describe("logs", () => {
	it.effect("fails with NotSignedIn without an identity", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;

			const result = yield* c
				.query(refs.public.logs.all, {})
				.pipe(Effect.result);

			assertFailure(result, new NotSignedIn());
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("add snapshots media metadata into the log", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			const result = yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 50,
			});
			assertEquals(result, "Added to library");

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			assertEquals(logs.length, 1);

			const log = logs[0];
			if (!log) throw new Error("expected one log");
			assertEquals(log.status, "reading");
			assertEquals(log.pageCount, 300);
			assertEquals(log.pagesRead, 50);
			assertEquals(log.mediaName, "The Hobbit");
			assertEquals(log.mediaType, "book");
			assertEquals(log.metadata.name, "The Hobbit");
			assertEquals(log.metadata.releaseYear, 1937);
			assertEquals(log.metadata.type, "book");
			assertEquals(log.metadata.sourceMediaId, "openlibrary:OL123");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("add returns Already added for a duplicate log", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			const first = yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
			});
			assertEquals(first, "Added to library");

			const second = yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
			});
			assertEquals(second, "Already added");

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			assertEquals(logs.length, 1);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("add and update store per-season episode counts", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, {
				media: tvMedia,
				status: "watching",
				episodesWatchedBySeason: [4, 2],
			});

			let logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");
			assertEquals(log.episodesWatchedBySeason, [4, 2]);

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "watching",
				episodesWatchedBySeason: [9, 0],
			});

			logs = yield* asUserA.query(refs.public.logs.all, {});
			const updatedLog = logs[0];
			if (!updatedLog) throw new Error("expected one log");
			assertEquals(updatedLog.episodesWatchedBySeason, [9, 0]);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("add sanitizes negative per-season counts", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, {
				media: tvMedia,
				status: "watching",
				episodesWatchedBySeason: [-3, 2.7],
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");
			assertEquals(log.episodesWatchedBySeason, [0, 2]);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect(
		"add fills in the creator on an existing media doc and refreshes snapshots",
		() =>
			Effect.gen(function* () {
				const c = yield* TestConfect.TestConfect;
				yield* seedUser(c, USER_A_AUTH_ID);

				const asUserA = asUser(c, USER_A_AUTH_ID);
				const mediaWithoutCreator = { ...bookMedia };

				yield* asUserA.mutation(refs.public.logs.add, {
					media: mediaWithoutCreator,
				});

				const second = yield* asUserA.mutation(refs.public.logs.add, {
					media: {
						...mediaWithoutCreator,
						creator: "J.R.R. Tolkien",
					},
				});
				assertEquals(second, "Already added");

				const logs = yield* asUserA.query(refs.public.logs.all, {});
				const log = logs[0];
				if (!log) throw new Error("expected one log");
				assertEquals(log.metadata.creator, "J.R.R. Tolkien");
				assertEquals(log.mediaCreator, "J.R.R. Tolkien");
			}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("logs from other users are invisible in all()", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			yield* seedUser(c, USER_B_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			const asUserB = asUser(c, USER_B_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });

			const logsB = yield* asUserB.query(refs.public.logs.all, {});
			assertEquals(logsB.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("all() joins the media doc for logs without a snapshot", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			// Seed a log directly without the denormalized snapshot fields.
			yield* c.run(
				Effect.gen(function* () {
					const reader = yield* DatabaseReader;
					const writer = yield* DatabaseWriter;

					const user = yield* reader
						.table("users")
						.index("by_auth_id", (q) =>
							q.eq("authId", USER_A_AUTH_ID),
						)
						.first();
					if (Option.isNone(user))
						throw new Error("seeded user missing");

					const mediaId = yield* writer.table("media").insert({
						name: "Legacy Media",
						releaseYear: null,
						sourceMediaId: "tmdb:legacy",
						type: "movie",
					});

					return yield* writer.table("logs").insert({
						userId: user.value._id,
						dbMediaId: mediaId,
						status: "watchlist",
						updatedTime: 0,
					});
				}),
			);

			const logs = yield* asUser(c, USER_A_AUTH_ID).query(
				refs.public.logs.all,
				{},
			);
			assertEquals(logs.length, 1);

			const log = logs[0];
			if (!log) throw new Error("expected one log");
			assertEquals(log.metadata.name, "Legacy Media");
			assertEquals(log.metadata.type, "movie");
			assertEquals(log.mediaName, undefined);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updateStatus validates the status against the media type", () =>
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

			const invalid = yield* asUserA
				.mutation(refs.public.logs.updateStatus, {
					logId: log._id,
					status: "watchlist",
				})
				.pipe(Effect.result);
			assertFailure(
				invalid,
				new InvalidStatus({ status: "watchlist", mediaType: "book" }),
			);

			yield* asUserA.mutation(refs.public.logs.updateStatus, {
				logId: log._id,
				status: "finished",
			});

			const updated = yield* asUserA.query(refs.public.logs.all, {});
			const updatedLog = updated[0];
			if (!updatedLog) throw new Error("expected one log");
			assertEquals(updatedLog.status, "finished");
			// finishing a book marks it fully read
			assertEquals(updatedLog.pagesRead, 300);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("update clamps pagesRead to pageCount", () =>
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
				pagesRead: 500,
			});

			const updated = yield* asUserA.query(refs.public.logs.all, {});
			const updatedLog = updated[0];
			if (!updatedLog) throw new Error("expected one log");
			assertEquals(updatedLog.pagesRead, 300);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("update rejects a non-positive pageCount", () =>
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

			const result = yield* asUserA
				.mutation(refs.public.logs.update, {
					logId: log._id,
					status: "reading",
					pageCount: 0,
				})
				.pipe(Effect.result);

			assertFailure(result, new InvalidPageCount());
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("remove deletes the log and the media it orphaned", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			assertEquals(yield* countMedia(c), 1);

			const result = yield* asUserA.mutation(refs.public.logs.remove, {
				logId: log._id,
			});
			assertEquals(result, null);

			const logsAfter = yield* asUserA.query(refs.public.logs.all, {});
			assertEquals(logsAfter.length, 0);
			assertEquals(yield* countMedia(c), 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("remove keeps media still referenced by another user's log", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			yield* seedUser(c, USER_B_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			const asUserB = asUser(c, USER_B_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });
			yield* asUserB.mutation(refs.public.logs.add, { media: bookMedia });

			const logsA = yield* asUserA.query(refs.public.logs.all, {});
			const logA = logsA[0];
			if (!logA) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.remove, {
				logId: logA._id,
			});

			assertEquals(yield* countMedia(c), 1);

			const logsB = yield* asUserB.query(refs.public.logs.all, {});
			assertEquals(logsB.length, 1);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("remove fails with LogNotFound for another user's log", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			yield* seedUser(c, USER_B_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			const asUserB = asUser(c, USER_B_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });

			const logsA = yield* asUserA.query(refs.public.logs.all, {});
			const logA = logsA[0];
			if (!logA) throw new Error("expected one log");

			const result = yield* asUserB
				.mutation(refs.public.logs.remove, { logId: logA._id })
				.pipe(Effect.result);

			assertFailure(result, new LogNotFound());
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updateCover sets and clears the custom cover", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.updateCover, {
				logId: log._id,
				customImage: "https://example.com/cover.jpg",
			});

			const withCover = yield* asUserA.query(refs.public.logs.all, {});
			const withCoverLog = withCover[0];
			if (!withCoverLog) throw new Error("expected one log");
			assertEquals(
				withCoverLog.customImage,
				"https://example.com/cover.jpg",
			);

			yield* asUserA.mutation(refs.public.logs.updateCover, {
				logId: log._id,
				customImage: null,
			});

			const withoutCover = yield* asUserA.query(refs.public.logs.all, {});
			const withoutCoverLog = withoutCover[0];
			if (!withoutCoverLog) throw new Error("expected one log");
			assertEquals(withoutCoverLog.customImage, null);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("getLoggedStatuses maps source ids to statuses", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
			});

			const statuses = yield* asUserA.query(
				refs.public.logs.getLoggedStatuses,
				{
					sourceMediaIds: ["openlibrary:OL123", "openlibrary:OL999"],
				},
			);

			assertEquals(statuses["openlibrary:OL123"]?.status, "reading");
			assertEquals(statuses["openlibrary:OL999"], null);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("getBySourceMediaId returns the log or null", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });

			const found = yield* asUserA.query(
				refs.public.logs.getBySourceMediaId,
				{
					sourceMediaId: "openlibrary:OL123",
				},
			);
			if (found === null) throw new Error("expected a log");
			assertEquals(found.metadata.name, "The Hobbit");

			const missing = yield* asUserA.query(
				refs.public.logs.getBySourceMediaId,
				{
					sourceMediaId: "openlibrary:OL999",
				},
			);
			assertEquals(missing, null);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("bulkDelete removes logs and cleans orphaned media", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });
			yield* asUserA.mutation(refs.public.logs.add, {
				media: { ...bookMedia, sourceMediaId: "openlibrary:OL456" },
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			assertEquals(logs.length, 2);

			const logIds = logs.map((log) => log._id);
			const result = yield* asUserA.mutation(
				refs.public.logs.bulkDelete,
				{
					logIds,
				},
			);
			assertEquals(result, null);

			const logsAfter = yield* asUserA.query(refs.public.logs.all, {});
			assertEquals(logsAfter.length, 0);
			assertEquals(yield* countMedia(c), 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("bulkUpdateStatus updates every log", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, { media: bookMedia });
			yield* asUserA.mutation(refs.public.logs.add, {
				media: { ...bookMedia, sourceMediaId: "openlibrary:OL456" },
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const logIds = logs.map((log) => log._id);

			const result = yield* asUserA.mutation(
				refs.public.logs.bulkUpdateStatus,
				{ logIds, status: "finished" },
			);
			assertEquals(result, null);

			const updated = yield* asUserA.query(refs.public.logs.all, {});
			for (const log of updated) {
				assertEquals(log.status, "finished");
			}
		}).pipe(Effect.provide(TestConfect.layer)),
	);
});
