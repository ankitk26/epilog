import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import { seedNovemberReadingDemo } from "./lib/readingDemo";
import { sessionChain } from "./lib/readingSessions";
import RequireUserImpl from "./middleware/RequireUser.impl";
import { CurrentUser } from "./middleware/RequireUser.spec";
import readingLogs, {
	InvalidSessionDate,
	LogNotFound,
	MediaNotFound,
	ReadingLogEntry,
	SessionNotFound,
} from "./readingLogs.spec";

const getAll = FunctionImpl.make(databaseSchema, readingLogs, "getAll", () =>
	Effect.gen(function* () {
		const reader = yield* DatabaseReader;
		const { user } = yield* CurrentUser;

		const sessions = yield* reader
			.table("readingLogs")
			.index("by_user_and_eventDate", (q) => q.eq("userId", user._id))
			.collect()
			.pipe(Effect.orDie);

		// One read per distinct book: a cover resolves through the media doc
		// plus the log's custom cover, shared across all of a book's days.
		const mediaIds = [
			...new Set(sessions.map((session) => session.dbMediaId)),
		];

		const mediaEntries = yield* Effect.forEach(
			mediaIds,
			(id) => reader.table("media").get(id).pipe(Effect.option),
			{ concurrency: "unbounded" },
		);

		const logEntries = yield* Effect.forEach(
			mediaIds,
			(id) =>
				reader
					.table("logs")
					.index("by_user_and_mediaId", (q) =>
						q.eq("userId", user._id).eq("dbMediaId", id),
					)
					.first()
					.pipe(Effect.orDie),
			{ concurrency: "unbounded" },
		);

		const mediaById = new Map(
			mediaEntries.flatMap((entry) =>
				Option.isSome(entry)
					? [[entry.value._id, entry.value] as const]
					: [],
			),
		);

		const logByMediaId = new Map(
			logEntries.flatMap((entry) =>
				Option.isSome(entry)
					? [[entry.value.dbMediaId, entry.value] as const]
					: [],
			),
		);

		const groupedByDate = new Map<string, ReadingLogEntry[]>();

		// Sessions arrive in date order. A day's own pages derive from the
		// book's previous position: each row asserts where the user was by
		// that day, so the calendar and the library dialog share one
		// history.
		const positionByMediaId = new Map<string, number>();

		for (const session of sessions) {
			const media = mediaById.get(session.dbMediaId);
			if (!media) {
				continue;
			}

			const log = logByMediaId.get(session.dbMediaId);

			const previous =
				positionByMediaId.get(session.dbMediaId) ??
				log?.seededPagesRead ??
				0;
			positionByMediaId.set(session.dbMediaId, session.pagesRead);

			const entry: ReadingLogEntry = {
				readingLogId: session._id,
				dbMediaId: session.dbMediaId,
				// The day's own count: the explicit day entry when one was
				// made (a re-read), the position delta otherwise.
				pages:
					session.pages ?? Math.max(0, session.pagesRead - previous),
				pagesRead: session.pagesRead,
				name: media.name,
				image: log?.customImage ?? media.image,
				creator: media.creator,
				eventDate: session.eventDate,
			};

			const existingGroup = groupedByDate.get(session.eventDate) ?? [];

			existingGroup.push(entry);
			groupedByDate.set(session.eventDate, existingGroup);
		}

		return Array.from(groupedByDate.entries()).map(
			([eventDate, entries]) => ({
				[eventDate]: entries,
			}),
		);
	}),
);

const seedNovemberDemo = FunctionImpl.make(
	databaseSchema,
	readingLogs,
	"seedNovemberDemo",
	() =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			return yield* seedNovemberReadingDemo(reader, writer, user);
		}),
);

const updatePages = FunctionImpl.make(
	databaseSchema,
	readingLogs,
	"updatePages",
	({ readingLogId, pages, pagesRead }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const session = yield* reader
				.table("readingLogs")
				.get(readingLogId)
				.pipe(Effect.option);

			if (Option.isNone(session) || session.value.userId !== user._id) {
				return yield* new SessionNotFound();
			}

			const log = yield* reader
				.table("logs")
				.index("by_user_and_mediaId", (q) =>
					q
						.eq("userId", user._id)
						.eq("dbMediaId", session.value.dbMediaId),
				)
				.first()
				.pipe(Effect.orDie);

			const chain = yield* sessionChain(
				reader,
				user._id,
				session.value.dbMediaId,
				Option.isSome(log) ? (log.value.seededPagesRead ?? 0) : 0,
			);
			const entry = chain.find(
				(chainEntry) => chainEntry.row._id === readingLogId,
			);

			if (entry === undefined) {
				return yield* new SessionNotFound();
			}

			// The entry comes as either the position the user reached by
			// this day, or the pages read this day alone — the position then
			// moves by the same amount, and the day's physical count rides
			// along so a re-read can show its full day.
			if (pagesRead !== undefined) {
				// Position mode: the day's own pages re-derive from where
				// the user was by this day. Positions are whole numbers and
				// never negative, and may pass the book's total, since
				// rereading counts as reading.
				const nextPosition = Math.max(0, Math.floor(pagesRead));

				// Zero asserts nothing was read by this day: the session
				// goes away rather than lingering at 0.
				if (nextPosition === 0) {
					yield* writer.table("readingLogs").delete(readingLogId);

					return "Session removed" as const;
				}

				if (nextPosition === entry.position) {
					return "No changes" as const;
				}

				if (nextPosition < entry.prevPosition) {
					// Earlier days already assert more reading by then.
					return "Position too low" as const;
				}

				// A later day asserts where the user was by then; this day
				// may not claim more than that.
				const nextEntry = chain.find(
					(chainEntry) =>
						chainEntry.row.eventDate > entry.row.eventDate,
				);
				if (
					nextEntry !== undefined &&
					nextPosition > nextEntry.position
				) {
					return "Position too high" as const;
				}

				// A position at the day's start means nothing was read: the
				// session goes away instead of lingering at 0.
				if (nextPosition === entry.prevPosition) {
					yield* writer.table("readingLogs").delete(readingLogId);

					return "Session removed" as const;
				}

				yield* writer
					.table("readingLogs")
					.patch(readingLogId, {
						pagesRead: nextPosition,
						// A position entry re-derives the day's pages.
						pages: undefined,
						updatedAt: Date.now(),
					})
					.pipe(Effect.orDie);

				return "Pages updated" as const;
			}

			// Day mode: the day's physical count, with the position moving
			// by the same amount so totals stay honest.
			const dayPages = Math.max(0, Math.floor(pages ?? 0));

			if (dayPages === 0) {
				// Nothing was read that day: the session goes away.
				yield* writer.table("readingLogs").delete(readingLogId);

				return "Session removed" as const;
			}

			if (dayPages === entry.dayPages) {
				return "No changes" as const;
			}

			const nextPosition = entry.prevPosition + dayPages;

			// A later day asserts where the user was by then; this day may
			// not claim more than that.
			const nextEntry = chain.find(
				(chainEntry) => chainEntry.row.eventDate > entry.row.eventDate,
			);
			if (nextEntry !== undefined && nextPosition > nextEntry.position) {
				return "Position too high" as const;
			}

			yield* writer
				.table("readingLogs")
				.patch(readingLogId, {
					pagesRead: nextPosition,
					pages: dayPages,
					updatedAt: Date.now(),
				})
				.pipe(Effect.orDie);

			return "Pages updated" as const;
		}),
);

const addSession = FunctionImpl.make(
	databaseSchema,
	readingLogs,
	"addSession",
	({ dbMediaId, eventDate, pages, pagesRead, pageCount, localToday }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const normalizedDate = eventDate.replaceAll("-", "");

			if (!/^\d{8}$/.test(normalizedDate)) {
				return yield* new InvalidSessionDate({ eventDate });
			}

			// Backfilling is for forgotten days: the client bounds
			// navigation to the current month, so the only future guard
			// needed is against the client's own local date. Without one
			// (older clients) no date is rejected as future.
			if (
				localToday !== undefined &&
				/^\d{8}$/.test(localToday) &&
				normalizedDate > localToday
			) {
				return yield* new InvalidSessionDate({ eventDate });
			}

			const media = yield* reader
				.table("media")
				.get(dbMediaId)
				.pipe(Effect.option);

			if (Option.isNone(media) || media.value.type !== "book") {
				return yield* new MediaNotFound();
			}

			const log = yield* reader
				.table("logs")
				.index("by_user_and_mediaId", (q) =>
					q.eq("userId", user._id).eq("dbMediaId", dbMediaId),
				)
				.first()
				.pipe(Effect.orDie);

			if (Option.isNone(log)) {
				return yield* new LogNotFound();
			}

			if (log.value.status === "finished") {
				// A finished book can only be backfilled for a day before the
				// client's local today: its reading already belongs to the
				// past. Without a local date, nothing is allowed.
				const isPast =
					localToday !== undefined &&
					/^\d{8}$/.test(localToday) &&
					normalizedDate < localToday;

				if (!isPast) {
					return "Book finished" as const;
				}
			}

			// The book's session chain: where the user was by each day, the
			// seed included. This entry's position minus the chain's
			// position before this date is the day's own pages.
			const seed = log.value.seededPagesRead ?? 0;
			const chain = yield* sessionChain(
				reader,
				user._id,
				dbMediaId,
				seed,
			);
			const existingEntry = chain.find(
				(entry) => entry.row.eventDate === normalizedDate,
			);
			const prevPosition =
				existingEntry?.prevPosition ??
				chain
					.filter((entry) => entry.row.eventDate < normalizedDate)
					.at(-1)?.position ??
				seed;

			// The entry comes as either the position the user reached by
			// this day, or the pages read that day alone — a re-read can
			// outrun the position, so the day's physical count rides along
			// as an override while totals keep following the position.
			// Positions are whole numbers and never negative, and may pass
			// the book's total, since rereading counts as reading.
			const dayPages =
				pages !== undefined
					? Math.max(0, Math.floor(pages))
					: undefined;
			const nextPosition =
				pagesRead !== undefined
					? Math.max(0, Math.floor(pagesRead))
					: dayPages !== undefined
						? prevPosition + dayPages
						: undefined;

			if (
				pagesRead !== undefined &&
				nextPosition !== undefined &&
				nextPosition !== 0 &&
				nextPosition < prevPosition
			) {
				// Earlier days already assert more reading by then.
				return "Position too low" as const;
			}

			// A later day asserts where the user was by then; this day may
			// not claim more than that.
			const nextEntry = chain.find(
				(entry) => entry.row.eventDate > normalizedDate,
			);
			if (
				nextEntry !== undefined &&
				nextPosition !== undefined &&
				nextPosition > nextEntry.position
			) {
				return "Position too high" as const;
			}

			// The backfill dialog can also capture the book's total pages
			// alongside the session.
			if (
				pageCount !== undefined &&
				pageCount > 0 &&
				pageCount !== log.value.pageCount
			) {
				yield* writer
					.table("logs")
					.patch(log.value._id, { pageCount })
					.pipe(Effect.orDie);
			}

			// A position at or below the day's start means nothing was read
			// that day: only the total page count gets saved, with no
			// session and no status change. A session that already exists
			// for that day is removed — zeroing the day erases it rather
			// than leaving a 0 behind.
			if (nextPosition === undefined || nextPosition <= prevPosition) {
				if (existingEntry !== undefined) {
					yield* writer
						.table("readingLogs")
						.delete(existingEntry.row._id)
						.pipe(Effect.orDie);

					return "Session removed" as const;
				}

				return "Book updated" as const;
			}

			// Logging pages on a book that isn't being read starts it: the
			// library follows the reading log. A finished book stays
			// finished — a backfill only fills its history.
			if (
				log.value.status !== "reading" &&
				log.value.status !== "finished"
			) {
				yield* writer
					.table("logs")
					.patch(log.value._id, {
						status: "reading",
						updatedTime: Date.now(),
					})
					.pipe(Effect.orDie);
			}

			if (existingEntry !== undefined) {
				// Same book, same day: the day takes the new entry. A
				// position entry re-derives the day's pages; a day entry
				// records its physical count.
				yield* writer
					.table("readingLogs")
					.patch(existingEntry.row._id, {
						pagesRead: nextPosition,
						pages: dayPages,
						updatedAt: Date.now(),
					})
					.pipe(Effect.orDie);

				return "Session updated" as const;
			}

			yield* writer
				.table("readingLogs")
				.insert({
					userId: user._id,
					dbMediaId,
					eventDate: normalizedDate,
					pagesRead: nextPosition,
					...(dayPages !== undefined && { pages: dayPages }),
					updatedAt: Date.now(),
				})
				.pipe(Effect.orDie);

			// The log's pages-read position is computed from the session
			// chain — this session shows up in the dialog on its own.
			return "Session added" as const;
		}),
);

export default GroupImpl.make(databaseSchema, readingLogs).pipe(
	Layer.provide(RequireUserImpl),
	Layer.provide(getAll),
	Layer.provide(seedNovemberDemo),
	Layer.provide(updatePages),
	Layer.provide(addSession),
	GroupImpl.finalize,
);
