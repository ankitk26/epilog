import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { ReadingLogsDoc } from "../_generated/docs";
import type { Id } from "../_generated/id";
import type { DatabaseReader, DatabaseWriter } from "../_generated/services";
import type { LogStatus } from "./mediaTypes";

type Reader = typeof DatabaseReader.Service;
type Writer = typeof DatabaseWriter.Service;

export const eventDateKey = () => {
	const now = new Date();
	return `${now.getUTCFullYear().toString().padStart(4, "0")}${(
		now.getUTCMonth() + 1
	)
		.toString()
		.padStart(2, "0")}${now.getUTCDate().toString().padStart(2, "0")}`;
};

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

export type SessionChainEntry = {
	row: ReadingLogsDoc;
	position: number;
	dayPages: number;
	prevPosition: number;
};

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
