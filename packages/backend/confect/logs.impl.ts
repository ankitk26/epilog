import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type { LogsDoc } from "./_generated/docs";
import type { Id } from "./_generated/id";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import { refreshMediaSnapshots } from "./lib/mediaSnapshots";
import {
	defaultStatusByMediaType,
	validStatusesByMediaType,
} from "./lib/mediaStatuses";
import type { LogStatus, MediaType } from "./lib/mediaTypes";
import { eventDateKey } from "./lib/readingSessions";
import {
	currentPosition,
	pagesReadFor,
	recordReadingSession,
	removeReadingSessions,
	sessionChain,
} from "./lib/readingSessions";
import logs, {
	InvalidPageCount,
	InvalidStatus,
	LogNotFound,
	LogWithMetadata,
	MediaNotFound,
} from "./logs.spec";
import RequireUserImpl from "./middleware/RequireUser.impl";
import { CurrentUser } from "./middleware/RequireUser.spec";

type Reader = typeof DatabaseReader.Service;
type LogItem = typeof LogWithMetadata.Type;

// The reading-log day for an update: the client's local date when it
// supplies one, the server's UTC day otherwise.
const readingSessionDateKey = (readingSession: string | undefined) =>
	readingSession !== undefined && /^\d{8}$/.test(readingSession)
		? readingSession
		: eventDateKey();

// Per-season episode counts are client-supplied numbers: keep them
// non-negative integers so the stored array stays display-safe.
const sanitizeEpisodeCounts = (episodesWatchedBySeason: readonly number[]) =>
	episodesWatchedBySeason.map((count) => Math.max(0, Math.floor(count)));

// The log's computed pages-read position: the book's session-chain
// position, so the dialog and the calendar share one number. Book logs
// only — other media types carry no pages.
const computedPagesRead = (
	reader: Reader,
	log: LogsDoc,
	mediaType: MediaType,
): Effect.Effect<number | undefined> =>
	mediaType !== "book"
		? Effect.succeed(undefined)
		: Effect.map(
				currentPosition(
					reader,
					log.userId,
					log.dbMediaId,
					log.seededPagesRead ?? 0,
				),
				(position) => pagesReadFor(log, position),
			);

// The log with its computed position and its media metadata: either the
// full media document (when a log has no snapshot) or the denormalized
// display snapshot stored on the log itself. A precomputed position
// skips the session lookup — the library list shares one scan.
const logWithMetadata = (
	reader: Reader,
	log: LogsDoc,
	position: number | undefined,
): Effect.Effect<Option.Option<LogItem>> =>
	Effect.gen(function* () {
		const withPosition = (
			mediaType: MediaType,
			metadata: LogItem["metadata"],
		) =>
			Effect.gen(function* () {
				const pagesRead =
					position !== undefined
						? pagesReadFor(log, position)
						: yield* computedPagesRead(reader, log, mediaType);

				return Option.some({
					...log,
					...(pagesRead !== undefined && { pagesRead }),
					metadata,
				});
			});

		// Logs carry a denormalized media snapshot, so the common case needs
		// no extra reads. Fall back to joining the media table when a log
		// has no snapshot.
		if (
			log.mediaName !== undefined &&
			log.mediaType !== undefined &&
			log.mediaSourceMediaId !== undefined
		) {
			return yield* withPosition(log.mediaType, {
				name: log.mediaName,
				image: log.mediaImage,
				releaseYear: log.mediaReleaseYear ?? null,
				creator: log.mediaCreator,
				type: log.mediaType,
				sourceMediaId: log.mediaSourceMediaId,
			});
		}

		const media = yield* reader
			.table("media")
			.get(log.dbMediaId)
			.pipe(Effect.option);

		if (Option.isNone(media)) {
			return Option.none();
		}

		return yield* withPosition(media.value.type, media.value);
	});

// Resolve the media type for a log: prefer the log's own denormalized
// snapshot; read the media doc when a log has no snapshot.
const mediaTypeForLog = (reader: Reader, log: LogsDoc) =>
	Effect.gen(function* () {
		if (log.mediaType !== undefined) {
			return log.mediaType;
		}

		const media = yield* reader
			.table("media")
			.get(log.dbMediaId)
			.pipe(Effect.option);

		return Option.isSome(media) ? media.value.type : undefined;
	});

const findLogForUser = (
	reader: Reader,
	user: { _id: Id<"users"> },
	logId: Id<"logs">,
) => reader.table("logs").get(logId).pipe(Effect.option);

const all = FunctionImpl.make(databaseSchema, logs, "all", () =>
	Effect.gen(function* () {
		const reader = yield* DatabaseReader;
		const { user } = yield* CurrentUser;

		const userLogs = yield* reader
			.table("logs")
			.index(
				"by_user_and_updated_time",
				(q) => q.eq("userId", user._id),
				"desc",
			)
			.collect()
			.pipe(Effect.orDie);

		// One scan over every reading session lands each book's chain on
		// its current position, so the computed pages-read needs no
		// per-log queries. Sessions only exist for books.
		const sessions = yield* reader
			.table("readingLogs")
			.index("by_user_and_eventDate", (q) => q.eq("userId", user._id))
			.collect()
			.pipe(Effect.orDie);

		const positionByMediaId = new Map<string, number>();
		for (const session of sessions) {
			positionByMediaId.set(session.dbMediaId, session.pagesRead);
		}

		return yield* Effect.forEach(
			userLogs,
			(log) =>
				logWithMetadata(
					reader,
					log,
					positionByMediaId.get(log.dbMediaId) ??
						// A book without sessions sits at its seed.
						(log.mediaType === "book"
							? (log.seededPagesRead ?? 0)
							: undefined),
				),
			{ concurrency: "unbounded" },
		).pipe(
			Effect.map(
				Array.filterMap((option: Option.Option<LogItem>) =>
					Option.isSome(option)
						? Result.succeed(option.value)
						: Result.failVoid,
				),
			),
		);
	}),
);

const getLoggedStatuses = FunctionImpl.make(
	databaseSchema,
	logs,
	"getLoggedStatuses",
	({ sourceMediaIds }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const { user } = yield* CurrentUser;

			// Parallel lookups: this query re-runs whenever logs change and is
			// subscribed to per search-results grid. The denormalized
			// mediaSourceMediaId resolves the log in one indexed read; the
			// media doc is never needed here.
			const entries = yield* Effect.forEach(
				sourceMediaIds,
				(sourceMediaId) =>
					Effect.gen(function* () {
						const log = yield* reader
							.table("logs")
							.index("by_user_and_source_media_id", (q) =>
								q
									.eq("userId", user._id)
									.eq("mediaSourceMediaId", sourceMediaId),
							)
							.first()
							.pipe(Effect.orDie);

						return [
							sourceMediaId,
							Option.isSome(log)
								? {
										status: log.value.status,
										logId: log.value._id,
									}
								: null,
						] as const;
					}),
				{ concurrency: "unbounded" },
			);

			return Object.fromEntries(entries);
		}),
);

const getBySourceMediaId = FunctionImpl.make(
	databaseSchema,
	logs,
	"getBySourceMediaId",
	({ sourceMediaId }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const { user } = yield* CurrentUser;

			const media = yield* reader
				.table("media")
				.index("by_sourceId", (q) =>
					q.eq("sourceMediaId", sourceMediaId),
				)
				.first()
				.pipe(Effect.orDie);

			if (Option.isNone(media)) {
				return null;
			}

			const log = yield* reader
				.table("logs")
				.index("by_user_and_mediaId", (q) =>
					q.eq("userId", user._id).eq("dbMediaId", media.value._id),
				)
				.first()
				.pipe(Effect.orDie);

			if (Option.isNone(log)) {
				return null;
			}

			const pagesRead = yield* computedPagesRead(
				reader,
				log.value,
				media.value.type,
			);

			return {
				...log.value,
				...(pagesRead !== undefined && { pagesRead }),
				metadata: media.value,
			};
		}),
);

const add = FunctionImpl.make(
	databaseSchema,
	logs,
	"add",
	({
		media: mediaInput,
		status: requestedStatus,
		pageCount,
		pagesRead,
		episodesWatchedBySeason,
	}) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			// check if media entry exists
			const existingMedia = yield* reader
				.table("media")
				.index("by_sourceId", (q) =>
					q.eq("sourceMediaId", mediaInput.sourceMediaId),
				)
				.first()
				.pipe(Effect.orDie);

			let mediaId: Id<"media">;

			if (Option.isSome(existingMedia)) {
				// assign already existing id to mediaId
				mediaId = existingMedia.value._id;

				// fill in creator if it was never stored
				if (!existingMedia.value.creator && mediaInput.creator) {
					yield* writer
						.table("media")
						.patch(mediaId, { creator: mediaInput.creator })
						.pipe(Effect.orDie);

					// keep logs' denormalized snapshots in sync with the media doc
					yield* refreshMediaSnapshots(reader, writer, {
						...existingMedia.value,
						creator: mediaInput.creator,
					});
				}
			} else {
				// create new media entry and get its ID
				mediaId = yield* writer
					.table("media")
					.insert({
						image: mediaInput.image,
						name: mediaInput.name,
						releaseYear: mediaInput.releaseYear,
						creator: mediaInput.creator,
						sourceMediaId: mediaInput.sourceMediaId,
						type: mediaInput.type,
					})
					.pipe(Effect.orDie);
			}

			// check if media is already logged by current user
			const existingLog = yield* reader
				.table("logs")
				.index("by_user_and_mediaId", (q) =>
					q.eq("userId", user._id).eq("dbMediaId", mediaId),
				)
				.first()
				.pipe(Effect.orDie);

			// do nothing if given media is already logged
			if (Option.isSome(existingLog)) {
				// Let the caller explain why the media was not added.
				return "Already added";
			}

			// determine status: use provided if valid for type, otherwise default
			let status: LogStatus = defaultStatusByMediaType[mediaInput.type];
			if (
				requestedStatus !== undefined &&
				validStatusesByMediaType[mediaInput.type].has(requestedStatus)
			) {
				status = requestedStatus;
			}

			// add log for media with chosen or default status, snapshotting the
			// media's display fields so library queries don't need a join
			const snapshotSource = Option.isSome(existingMedia)
				? {
						name: existingMedia.value.name,
						image: existingMedia.value.image,
						releaseYear: existingMedia.value.releaseYear,
						creator:
							existingMedia.value.creator ?? mediaInput.creator,
						sourceMediaId: existingMedia.value.sourceMediaId,
						type: existingMedia.value.type,
					}
				: mediaInput;

			// The seeded base: pages read before tracking started. The
			// dialog's position derives from it plus the session sum. Only
			// progress-tracking books carry it.
			const tracksProgress = status === "reading" || status === "paused";

			// Episode counts ride along like a book's page counts: only
			// progress-tracking tv logs carry them. Anime is excluded —
			// it comes from MAL, so TMDB season data doesn't apply.
			const tracksEpisodes =
				mediaInput.type === "tv" &&
				(status === "watching" ||
					status === "paused" ||
					status === "completed");

			yield* writer
				.table("logs")
				.insert({
					dbMediaId: mediaId,
					status,
					updatedTime: Date.now(),
					userId: user._id,
					pageCount: tracksProgress ? pageCount : undefined,
					...(tracksProgress && {
						seededPagesRead: pagesRead ?? 0,
					}),
					...(tracksEpisodes &&
						episodesWatchedBySeason !== undefined && {
							episodesWatchedBySeason: sanitizeEpisodeCounts(
								episodesWatchedBySeason,
							),
						}),
					mediaName: snapshotSource.name,
					mediaImage: snapshotSource.image,
					mediaReleaseYear: snapshotSource.releaseYear,
					mediaCreator: snapshotSource.creator,
					mediaType: snapshotSource.type,
					mediaSourceMediaId: snapshotSource.sourceMediaId,
				})
				.pipe(Effect.orDie);

			return "Added to library";
		}),
);

const remove = FunctionImpl.make(databaseSchema, logs, "remove", ({ logId }) =>
	Effect.gen(function* () {
		const reader = yield* DatabaseReader;
		const writer = yield* DatabaseWriter;
		const { user } = yield* CurrentUser;

		const existingLog = yield* findLogForUser(reader, user, logId);

		// check if log exists or belongs to logged-in user
		if (
			Option.isNone(existingLog) ||
			existingLog.value.userId !== user._id
		) {
			return yield* new LogNotFound();
		}

		yield* writer.table("logs").delete(logId);

		// The book's daily reading log goes with its library entry.
		yield* removeReadingSessions(
			reader,
			writer,
			existingLog.value.userId,
			existingLog.value.dbMediaId,
		);

		// Media is shared between users, so only remove it once no logs still
		// reference it.
		const remainingLog = yield* reader
			.table("logs")
			.index("by_media_and_status", (q) =>
				q.eq("dbMediaId", existingLog.value.dbMediaId),
			)
			.first()
			.pipe(Effect.orDie);

		if (Option.isNone(remainingLog)) {
			yield* writer.table("media").delete(existingLog.value.dbMediaId);
		}

		return null;
	}),
);

const updateStatus = FunctionImpl.make(
	databaseSchema,
	logs,
	"updateStatus",
	({ logId, status: nextStatus, readingSession }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const existingLog = yield* findLogForUser(reader, user, logId);

			// check if user trying to update the doc is the doc's owner
			if (
				Option.isNone(existingLog) ||
				existingLog.value.userId !== user._id
			) {
				return yield* new LogNotFound();
			}
			const log = existingLog.value;

			const mediaType = yield* mediaTypeForLog(reader, log);
			if (mediaType === undefined) {
				return yield* new MediaNotFound();
			}

			if (!validStatusesByMediaType[mediaType].has(nextStatus)) {
				return yield* new InvalidStatus({
					status: nextStatus,
					mediaType,
				});
			}

			const pagesRead =
				nextStatus === "finished" &&
				mediaType === "book" &&
				log.pageCount !== undefined
					? log.pageCount
					: undefined;

			yield* writer
				.table("logs")
				.patch(logId, {
					status: nextStatus,
					updatedTime: Date.now(),
				})
				.pipe(Effect.orDie);

			// Marking a book finished jumps its progress to the page count,
			// so the jump lands in today's reading session. The position
			// itself is computed from the session chain — nothing to store
			// here.
			if (pagesRead !== undefined) {
				const position = yield* currentPosition(
					reader,
					user._id,
					log.dbMediaId,
					log.seededPagesRead ?? 0,
				);
				const jump = pagesRead - (pagesReadFor(log, position) ?? 0);

				if (jump > 0) {
					yield* recordReadingSession(
						reader,
						writer,
						user._id,
						log.dbMediaId,
						pagesRead,
						readingSessionDateKey(readingSession),
					);
				}
			}

			return null;
		}),
);

const update = FunctionImpl.make(
	databaseSchema,
	logs,
	"update",
	({
		logId,
		status: nextStatus,
		pageCount,
		pagesRead,
		episodesWatchedBySeason,
		customImage,
		readingSession,
	}) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const existingLog = yield* findLogForUser(reader, user, logId);

			if (
				Option.isNone(existingLog) ||
				existingLog.value.userId !== user._id
			) {
				return yield* new LogNotFound();
			}
			const log = existingLog.value;

			const mediaType = yield* mediaTypeForLog(reader, log);
			if (mediaType === undefined) {
				return yield* new MediaNotFound();
			}

			if (!validStatusesByMediaType[mediaType].has(nextStatus)) {
				return yield* new InvalidStatus({
					status: nextStatus,
					mediaType,
				});
			}

			if (
				(nextStatus === "reading" || nextStatus === "paused") &&
				mediaType === "book" &&
				pageCount !== undefined &&
				pageCount <= 0
			) {
				return yield* new InvalidPageCount();
			}

			const totalPages =
				pageCount !== undefined ? pageCount : log.pageCount;

			// What the update moves the position to: the dialog's explicit
			// pages read, or the page count when finishing a book. Clamped
			// to the page count like the computed total is. Pages are a book
			// concern; other media types carry none.
			const isBook = mediaType === "book";
			const requested = isBook
				? nextStatus === "finished" && totalPages !== undefined
					? totalPages
					: pagesRead !== undefined && totalPages !== undefined
						? Math.min(pagesRead, totalPages)
						: pagesRead
				: undefined;

			const seed = isBook ? (log.seededPagesRead ?? 0) : 0;
			const chain = isBook
				? yield* sessionChain(reader, user._id, log.dbMediaId, seed)
				: undefined;

			// The chain's landing position: the last day's assertion, or the
			// seed before any day was logged.
			const position =
				chain !== undefined
					? (chain.at(-1)?.position ?? seed)
					: undefined;
			const computedPagesRead =
				position !== undefined
					? pagesReadFor(log, position)
					: undefined;

			yield* writer
				.table("logs")
				.patch(logId, {
					status: nextStatus,
					updatedTime: Date.now(),
					...(pageCount !== undefined && { pageCount }),
					...(episodesWatchedBySeason !== undefined && {
						episodesWatchedBySeason: sanitizeEpisodeCounts(
							episodesWatchedBySeason,
						),
					}),
					...(customImage !== undefined && { customImage }),
				})
				.pipe(Effect.orDie);

			if (
				chain !== undefined &&
				requested !== undefined &&
				computedPagesRead !== undefined
			) {
				if (
					requested < computedPagesRead &&
					nextStatus !== "finished"
				) {
					// A downward move corrects history rather than logging
					// negative pages. The seed absorbs it while no day has
					// asserted a position; after that the most recent assertion
					// was too high and comes down. When even the day before
					// that read more, the calendar has to settle the history
					// first.
					const last = chain.at(-1);

					if (last === undefined) {
						// No asserted day: the seed absorbs the correction.
						// With an empty chain the position equals the seed,
						// so the seed becomes the requested position.
						yield* writer
							.table("logs")
							.patch(logId, {
								seededPagesRead: requested,
							})
							.pipe(Effect.orDie);
					} else if (requested >= last.prevPosition) {
						// The most recent day read less than it claimed.
						yield* writer
							.table("readingLogs")
							.patch(last.row._id, {
								pagesRead: requested,
								updatedAt: Date.now(),
							})
							.pipe(Effect.orDie);
					} else {
						return "Behind history" as const;
					}
				} else if (requested > computedPagesRead) {
					// A positive jump in pages read is today's reading session
					// in the reading-log calendar; the day's position becomes
					// the new total. The computed position follows the chain
					// on its own — nothing more to store.
					yield* recordReadingSession(
						reader,
						writer,
						user._id,
						log.dbMediaId,
						requested,
						readingSessionDateKey(readingSession),
					);
				}
			}

			return null;
		}),
);

const updateCover = FunctionImpl.make(
	databaseSchema,
	logs,
	"updateCover",
	({ logId, customImage }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const existingLog = yield* findLogForUser(reader, user, logId);

			if (
				Option.isNone(existingLog) ||
				existingLog.value.userId !== user._id
			) {
				return yield* new LogNotFound();
			}

			yield* writer
				.table("logs")
				.patch(logId, { customImage })
				.pipe(Effect.orDie);

			return null;
		}),
);

const bulkUpdateStatus = FunctionImpl.make(
	databaseSchema,
	logs,
	"bulkUpdateStatus",
	({ logIds, status: nextStatus }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const logsFound = yield* Effect.forEach(
				logIds,
				(id) => reader.table("logs").get(id).pipe(Effect.option),
				{ concurrency: "unbounded" },
			);

			// Verify all logs belong to the user
			for (const log of logsFound) {
				if (Option.isNone(log) || log.value.userId !== user._id) {
					return yield* new LogNotFound();
				}
			}

			// Verify status is valid for each log's media type
			for (const log of logsFound) {
				if (Option.isNone(log)) continue;

				const media = yield* reader
					.table("media")
					.get(log.value.dbMediaId)
					.pipe(Effect.option);

				if (Option.isNone(media)) {
					return yield* new MediaNotFound();
				}

				if (
					!validStatusesByMediaType[media.value.type].has(nextStatus)
				) {
					return yield* new InvalidStatus({
						status: nextStatus,
						mediaType: media.value.type,
					});
				}
			}

			const updatedTime = Date.now();

			// Update all media logs
			yield* Effect.forEach(
				logIds,
				(id) =>
					writer
						.table("logs")
						.patch(id, {
							status: nextStatus,
							updatedTime,
						})
						.pipe(Effect.orDie),
				{ concurrency: "unbounded" },
			);

			return null;
		}),
);

const bulkDelete = FunctionImpl.make(
	databaseSchema,
	logs,
	"bulkDelete",
	({ logIds }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const logsFound = yield* Effect.forEach(
				logIds,
				(id) => reader.table("logs").get(id).pipe(Effect.option),
				{ concurrency: "unbounded" },
			);

			// Verify all media logs belong to the user
			for (const log of logsFound) {
				if (Option.isNone(log) || log.value.userId !== user._id) {
					return yield* new LogNotFound();
				}
			}

			// Delete all media logs
			yield* Effect.forEach(
				logIds,
				(id) => writer.table("logs").delete(id),
				{ concurrency: "unbounded" },
			);

			// The books' daily reading logs go with their library entries.
			yield* Effect.forEach(
				logsFound,
				(log) =>
					Option.isSome(log)
						? removeReadingSessions(
								reader,
								writer,
								log.value.userId,
								log.value.dbMediaId,
							)
						: Effect.void,
				{ concurrency: "unbounded" },
			);

			// Media is shared between users. Clean up media whose last log was
			// removed by this bulk operation.
			const mediaIds = new Set(
				logsFound.flatMap((log) =>
					Option.isSome(log) ? [log.value.dbMediaId] : [],
				),
			);
			for (const mediaId of mediaIds) {
				const remainingLog = yield* reader
					.table("logs")
					.index("by_media_and_status", (q) =>
						q.eq("dbMediaId", mediaId),
					)
					.first()
					.pipe(Effect.orDie);

				if (Option.isNone(remainingLog)) {
					yield* writer.table("media").delete(mediaId);
				}
			}

			return null;
		}),
);

export default GroupImpl.make(databaseSchema, logs).pipe(
	Layer.provide(RequireUserImpl),
	Layer.provide(all),
	Layer.provide(getLoggedStatuses),
	Layer.provide(getBySourceMediaId),
	Layer.provide(add),
	Layer.provide(remove),
	Layer.provide(updateStatus),
	Layer.provide(update),
	Layer.provide(updateCover),
	Layer.provide(bulkUpdateStatus),
	Layer.provide(bulkDelete),
	GroupImpl.finalize,
);
