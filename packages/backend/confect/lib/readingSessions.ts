import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { ReadingLogsDoc } from "../_generated/docs";
import type { Id } from "../_generated/id";
import type { DatabaseReader, DatabaseWriter } from "../_generated/services";
import type { LogStatus } from "./mediaTypes";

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
	position: number,
	eventDate: string,
): Effect.Effect<void> =>
	Effect.gen(function* () {
		if (position <= 0) {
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
			// The day's position moves up to the book's new total; the
			// day's own pages grow by the same jump, keeping an explicit
			// day count (a re-read) honest.
			yield* writer
				.table("readingLogs")
				.patch(existingSession.value._id, {
					pagesRead: position,
					...(existingSession.value.pages !== undefined && {
						pages:
							existingSession.value.pages +
							(position - existingSession.value.pagesRead),
					}),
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
				pagesRead: position,
				updatedAt: Date.now(),
			})
			.pipe(Effect.orDie);
	});

// One row of a book's session chain, in date order. A row asserts the
// position the user reached ("pages read up to that day", seed
// included); its day's own pages derive from the previous position.
export type SessionChainEntry = {
	row: ReadingLogsDoc;
	// The position the chain lands on after this row.
	position: number;
	// The pages read on this row's day.
	dayPages: number;
	// The position the chain was at before this row.
	prevPosition: number;
};

// The book's session chain in date order: the positions the user
// asserted over time, with each day's pages derived from the one
// before. This is the single view both the calendar and the library
// dialog build on.
export const sessionChain = (
	reader: Reader,
	userId: Id<"users">,
	dbMediaId: Id<"media">,
	seed: number,
): Effect.Effect<Array<SessionChainEntry>> =>
	Effect.gen(function* () {
		const rows = yield* reader
			.table("readingLogs")
			.index("by_user_and_mediaId_and_eventDate", (q) =>
				q.eq("userId", userId).eq("dbMediaId", dbMediaId),
			)
			.collect()
			.pipe(Effect.orDie);

		let previous = seed;

		return rows.map((row) => {
			const prevPosition = previous;
			previous = row.pagesRead;

			return {
				row,
				position: row.pagesRead,
				dayPages: Math.max(0, row.pagesRead - prevPosition),
				prevPosition,
			};
		});
	});

// The book's current position: the seed plus its whole session chain —
// the latest row's assertion, or the seed before any day was logged.
export const currentPosition = (
	reader: Reader,
	userId: Id<"users">,
	dbMediaId: Id<"media">,
	seed: number,
): Effect.Effect<number> =>
	Effect.gen(function* () {
		const last = yield* reader
			.table("readingLogs")
			.index(
				"by_user_and_mediaId_and_eventDate",
				(q) => q.eq("userId", userId).eq("dbMediaId", dbMediaId),
				"desc",
			)
			.first()
			.pipe(Effect.orDie);

		return Option.isNone(last) ? seed : last.value.pagesRead;
	});

// The dialog's pages-read position, derived — never stored — from the
// book's current position. Both views read the same sessions, so the
// library and the reading-log calendar cannot disagree. A finished book
// sits at its page count, and the total clamps to the page count.
export const pagesReadFor = (
	log: {
		status: LogStatus;
		pageCount?: number | undefined;
	},
	currentPosition: number,
): number | undefined => {
	if (log.status === "finished" && log.pageCount !== undefined) {
		return log.pageCount;
	}

	return Math.max(
		0,
		Math.min(currentPosition, log.pageCount ?? Number.POSITIVE_INFINITY),
	);
};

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
