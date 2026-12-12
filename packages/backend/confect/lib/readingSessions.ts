import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { Id } from "../_generated/id";
import type { DatabaseReader, DatabaseWriter } from "../_generated/services";

type Reader = typeof DatabaseReader.Service;
type Writer = typeof DatabaseWriter.Service;

// The reading log's date key: the UTC day the pages were updated, in the
// same YYYYMMDD shape movieEvents uses. Used only as a fallback when a
// client does not supply its local date.
export const eventDateKey = () => {
	const now = new Date();
	return `${now.getUTCFullYear().toString().padStart(4, "0")}${(
		now.getUTCMonth() + 1
	)
		.toString()
		.padStart(2, "0")}${now.getUTCDate().toString().padStart(2, "0")}`;
};

// Records a book's page progress on the given date. The log only tracks
// progress forward: shrinking "pages read" corrects an entry rather than
// un-reading pages, so it never subtracts.
export const recordReadingSession = (
	reader: Reader,
	writer: Writer,
	userId: Id<"users">,
	dbMediaId: Id<"media">,
	delta: number,
	eventDate: string,
): Effect.Effect<void> =>
	Effect.gen(function* () {
		if (delta <= 0) {
			return;
		}

		const existingSession = yield* reader
			.table("readingLogs")
			.index("by_user_and_mediaId_and_eventDate", (q) =>
				q
					.eq("userId", userId)
					.eq("dbMediaId", dbMediaId)
					.eq("eventDate", eventDate),
			)
			.first()
			.pipe(Effect.orDie);

		if (Option.isSome(existingSession)) {
			yield* writer
				.table("readingLogs")
				.patch(existingSession.value._id, {
					pages: existingSession.value.pages + delta,
					updatedAt: Date.now(),
				})
				.pipe(Effect.orDie);
			return;
		}

		yield* writer
			.table("readingLogs")
			.insert({
				userId,
				dbMediaId,
				eventDate,
				pages: delta,
				updatedAt: Date.now(),
			})
			.pipe(Effect.orDie);
	});

// After a day's session changes, the library log's pagesRead moves by
// the same delta, clamped to the page count. The total is maintained
// incrementally — one log read, no session rescan — which also keeps a
// seeded pagesRead (logs.add stores one without any session) intact.
// updatedTime stays put — a session edit changes progress history, not
// the book's current status.
export const shiftLogPagesRead = (
	reader: Reader,
	writer: Writer,
	userId: Id<"users">,
	dbMediaId: Id<"media">,
	delta: number,
): Effect.Effect<void> =>
	Effect.gen(function* () {
		const log = yield* reader
			.table("logs")
			.index("by_user_and_mediaId", (q) =>
				q.eq("userId", userId).eq("dbMediaId", dbMediaId),
			)
			.first()
			.pipe(Effect.orDie);

		if (Option.isNone(log)) {
			return;
		}

		const pagesRead = Math.max(
			0,
			Math.min(
				(log.value.pagesRead ?? 0) + delta,
				log.value.pageCount ?? Number.POSITIVE_INFINITY,
			),
		);

		if (pagesRead === (log.value.pagesRead ?? 0)) {
			return;
		}

		yield* writer
			.table("logs")
			.patch(log.value._id, { pagesRead })
			.pipe(Effect.orDie);
	});

// Removes every session a user logged for a book, used when the book's
// library entry goes away.
export const removeReadingSessions = (
	reader: Reader,
	writer: Writer,
	userId: Id<"users">,
	dbMediaId: Id<"media">,
): Effect.Effect<void> =>
	Effect.gen(function* () {
		const sessions = yield* reader
			.table("readingLogs")
			.index("by_user_and_mediaId_and_eventDate", (q) =>
				q.eq("userId", userId).eq("dbMediaId", dbMediaId),
			)
			.collect()
			.pipe(Effect.orDie);

		yield* Effect.forEach(
			sessions,
			(session) => writer.table("readingLogs").delete(session._id),
			{ concurrency: "unbounded" },
		).pipe(Effect.orDie);
	});
