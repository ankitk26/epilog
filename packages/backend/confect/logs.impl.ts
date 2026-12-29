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

const readingSessionDateKey = (readingSession: string | undefined) =>
	readingSession !== undefined && /^\d{8}$/.test(readingSession)
		? readingSession
		: eventDateKey();

const sanitizeEpisodeCounts = (episodesWatchedBySeason: readonly number[]) =>
	episodesWatchedBySeason.map((count) => Math.max(0, Math.floor(count)));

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

			const existingMedia = yield* reader
				.table("media")
				.index("by_sourceId", (q) =>
					q.eq("sourceMediaId", mediaInput.sourceMediaId),
				)
				.first()
				.pipe(Effect.orDie);

			let mediaId: Id<"media">;

			if (Option.isSome(existingMedia)) {
				mediaId = existingMedia.value._id;

				if (!existingMedia.value.creator && mediaInput.creator) {
					yield* writer
						.table("media")
						.patch(mediaId, { creator: mediaInput.creator })
						.pipe(Effect.orDie);

					yield* refreshMediaSnapshots(reader, writer, {
						...existingMedia.value,
						creator: mediaInput.creator,
					});
				}
			} else {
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

			const existingLog = yield* reader
				.table("logs")
				.index("by_user_and_mediaId", (q) =>
					q.eq("userId", user._id).eq("dbMediaId", mediaId),
				)
				.first()
				.pipe(Effect.orDie);

			if (Option.isSome(existingLog)) {
				return "alreadyAdded" as const;
			}

			let status: LogStatus = defaultStatusByMediaType[mediaInput.type];
			if (
				requestedStatus !== undefined &&
				validStatusesByMediaType[mediaInput.type].has(requestedStatus)
			) {
				status = requestedStatus;
			}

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

			const tracksProgress = status === "reading" || status === "paused";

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

			return "addedToLibrary" as const;
		}),
);

const remove = FunctionImpl.make(databaseSchema, logs, "remove", ({ logId }) =>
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

		yield* writer.table("logs").delete(logId);

		yield* removeReadingSessions(
			reader,
			writer,
			existingLog.value.userId,
			existingLog.value.dbMediaId,
		);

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
					const last = chain.at(-1);

					if (last === undefined) {
						yield* writer
							.table("logs")
							.patch(logId, {
								seededPagesRead: requested,
							})
							.pipe(Effect.orDie);
					} else if (requested >= last.prevPosition) {
						yield* writer
							.table("readingLogs")
							.patch(last.row._id, {
								pagesRead: requested,
								updatedAt: Date.now(),
							})
							.pipe(Effect.orDie);
					} else {
						return "behindHistory" as const;
					}
				} else if (requested > computedPagesRead) {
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

			for (const log of logsFound) {
				if (Option.isNone(log) || log.value.userId !== user._id) {
					return yield* new LogNotFound();
				}
			}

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

			for (const log of logsFound) {
				if (Option.isNone(log) || log.value.userId !== user._id) {
					return yield* new LogNotFound();
				}
			}

			yield* Effect.forEach(
				logIds,
				(id) => writer.table("logs").delete(id),
				{ concurrency: "unbounded" },
			);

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
