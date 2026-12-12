import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import { seedNovemberReadingDemo } from "./lib/readingDemo";
import { shiftLogPagesRead } from "./lib/readingSessions";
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

		for (const session of sessions) {
			const media = mediaById.get(session.dbMediaId);
			if (!media) {
				continue;
			}

			const log = logByMediaId.get(session.dbMediaId);

			const entry: ReadingLogEntry = {
				readingLogId: session._id,
				dbMediaId: session.dbMediaId,
				pages: session.pages,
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
	({ readingLogId, pages }) =>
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

			// Page counts are whole numbers and never negative. A session
			// may pass the book's total: rereading counts as reading.
			const nextPages = Math.max(0, Math.floor(pages));

			if (nextPages === session.value.pages) {
				return "No changes" as const;
			}

			// Zeroing a session out means nothing was read that day after
			// all: the session goes away instead of lingering at 0.
			if (nextPages === 0) {
				yield* writer.table("readingLogs").delete(readingLogId);

				// Zeroing the day un-reads its pages.
				yield* shiftLogPagesRead(
					reader,
					writer,
					user._id,
					session.value.dbMediaId,
					-session.value.pages,
				);

				return "Session removed" as const;
			}

			yield* writer
				.table("readingLogs")
				.patch(readingLogId, {
					pages: nextPages,
					updatedAt: Date.now(),
				})
				.pipe(Effect.orDie);

			// The day's total replaces the old one.
			yield* shiftLogPagesRead(
				reader,
				writer,
				user._id,
				session.value.dbMediaId,
				nextPages - session.value.pages,
			);

			return "Pages updated" as const;
		}),
);

const addSession = FunctionImpl.make(
	databaseSchema,
	readingLogs,
	"addSession",
	({ dbMediaId, eventDate, pages, pageCount, localToday }) =>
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

			const nextPages = Math.max(0, Math.floor(pages));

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

			// Zero pages means nothing was read that day: only the total
			// page count gets saved, with no session and no status change.
			// A session that already exists for that day is removed —
			// zeroing the day erases it rather than leaving a 0 behind.
			if (nextPages === 0) {
				const existingSession = yield* reader
					.table("readingLogs")
					.index("by_user_and_mediaId_and_eventDate", (q) =>
						q
							.eq("userId", user._id)
							.eq("dbMediaId", dbMediaId)
							.eq("eventDate", normalizedDate),
					)
					.first()
					.pipe(Effect.orDie);

				if (Option.isSome(existingSession)) {
					yield* writer
						.table("readingLogs")
						.delete(existingSession.value._id)
						.pipe(Effect.orDie);

					// Zeroing the day un-reads its pages.
					yield* shiftLogPagesRead(
						reader,
						writer,
						user._id,
						dbMediaId,
						-existingSession.value.pages,
					);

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

			const existingSession = yield* reader
				.table("readingLogs")
				.index("by_user_and_mediaId_and_eventDate", (q) =>
					q
						.eq("userId", user._id)
						.eq("dbMediaId", dbMediaId)
						.eq("eventDate", normalizedDate),
				)
				.first()
				.pipe(Effect.orDie);

			if (Option.isSome(existingSession)) {
				// Same book, same day: the day's pages become the new count.
				yield* writer
					.table("readingLogs")
					.patch(existingSession.value._id, {
						pages: nextPages,
						updatedAt: Date.now(),
					})
					.pipe(Effect.orDie);

				// The day's total replaces the old one.
				yield* shiftLogPagesRead(
					reader,
					writer,
					user._id,
					dbMediaId,
					nextPages - existingSession.value.pages,
				);

				return "Session updated" as const;
			}

			yield* writer
				.table("readingLogs")
				.insert({
					userId: user._id,
					dbMediaId,
					eventDate: normalizedDate,
					pages: nextPages,
					updatedAt: Date.now(),
				})
				.pipe(Effect.orDie);

			yield* shiftLogPagesRead(reader, writer, user._id, dbMediaId, nextPages);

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
