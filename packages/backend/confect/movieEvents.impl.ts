import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type { Id } from "./_generated/id";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import { refreshMediaSnapshots } from "./lib/mediaSnapshots";
import RequireUserImpl from "./middleware/RequireUser.impl";
import { CurrentUser } from "./middleware/RequireUser.spec";
import movieEvents, {
	CalendarMovieEvent,
	EventNotFound,
	InvalidEventDate,
} from "./movieEvents.spec";

const EVENT_ADDED = "Event added" as const;
const ALREADY_ADDED = "Already added" as const;
const NO_CHANGES = "No changes" as const;
const EVENT_DATE_UPDATED = "Event date updated" as const;
const EVENT_DELETED = "Event deleted" as const;

const normalizeEventDate = (eventDate: string) =>
	Effect.gen(function* () {
		const normalizedEventDate = eventDate.replaceAll("-", "");

		if (!/^\d{8}$/.test(normalizedEventDate)) {
			return yield* new InvalidEventDate({ eventDate });
		}

		return normalizedEventDate;
	});

const add = FunctionImpl.make(
	databaseSchema,
	movieEvents,
	"add",
	({ media: mediaInput, eventDate }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const normalizedEventDate = yield* normalizeEventDate(eventDate);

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
						type: "movie",
					})
					.pipe(Effect.orDie);
			}

			const existingEvent = yield* reader
				.table("movieEvents")
				.index("by_user_and_mediaId_and_eventDate", (q) =>
					q
						.eq("userId", user._id)
						.eq("dbMediaId", mediaId)
						.eq("eventDate", normalizedEventDate),
				)
				.first()
				.pipe(Effect.orDie);

			// do nothing if given movie is already entered
			if (Option.isSome(existingEvent)) {
				// Let the caller explain why the movie was not added.
				return ALREADY_ADDED;
			}

			const existingLog = yield* reader
				.table("logs")
				.index("by_user_and_mediaId", (q) =>
					q.eq("userId", user._id).eq("dbMediaId", mediaId),
				)
				.first()
				.pipe(Effect.orDie);

			if (Option.isSome(existingLog)) {
				yield* writer
					.table("logs")
					.patch(existingLog.value._id, {
						status: "watched",
						updatedTime: Date.now(),
					})
					.pipe(Effect.orDie);
			} else {
				yield* writer
					.table("logs")
					.insert({
						userId: user._id,
						dbMediaId: mediaId,
						status: "watched",
						updatedTime: Date.now(),
						mediaName: mediaInput.name,
						mediaImage: mediaInput.image,
						mediaReleaseYear: mediaInput.releaseYear,
						mediaCreator: mediaInput.creator,
						mediaType: "movie",
						mediaSourceMediaId: mediaInput.sourceMediaId,
					})
					.pipe(Effect.orDie);
			}

			yield* writer
				.table("movieEvents")
				.insert({
					userId: user._id,
					dbMediaId: mediaId,
					eventDate: normalizedEventDate,
				})
				.pipe(Effect.orDie);

			return EVENT_ADDED;
		}),
);

const updateEventDate = FunctionImpl.make(
	databaseSchema,
	movieEvents,
	"updateEventDate",
	({ movieEventId, eventDate }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const normalizedEventDate = yield* normalizeEventDate(eventDate);

			const existingEvent = yield* reader
				.table("movieEvents")
				.get(movieEventId)
				.pipe(Effect.option);

			if (
				Option.isNone(existingEvent) ||
				existingEvent.value.userId !== user._id
			) {
				return yield* new EventNotFound();
			}
			const movieEvent = existingEvent.value;

			if (movieEvent.eventDate === normalizedEventDate) {
				return NO_CHANGES;
			}

			const conflictingEvent = yield* reader
				.table("movieEvents")
				.index("by_user_and_mediaId_and_eventDate", (q) =>
					q
						.eq("userId", user._id)
						.eq("dbMediaId", movieEvent.dbMediaId)
						.eq("eventDate", normalizedEventDate),
				)
				.first()
				.pipe(Effect.orDie);

			if (
				Option.isSome(conflictingEvent) &&
				conflictingEvent.value._id !== movieEvent._id
			) {
				return ALREADY_ADDED;
			}

			yield* writer
				.table("movieEvents")
				.patch(movieEventId, { eventDate: normalizedEventDate })
				.pipe(Effect.orDie);

			return EVENT_DATE_UPDATED;
		}),
);

const remove = FunctionImpl.make(
	databaseSchema,
	movieEvents,
	"remove",
	({ movieEventId }) =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;
			const { user } = yield* CurrentUser;

			const existingEvent = yield* reader
				.table("movieEvents")
				.get(movieEventId)
				.pipe(Effect.option);

			if (
				Option.isNone(existingEvent) ||
				existingEvent.value.userId !== user._id
			) {
				return yield* new EventNotFound();
			}

			yield* writer.table("movieEvents").delete(movieEventId);

			return EVENT_DELETED;
		}),
);

const getAll = FunctionImpl.make(databaseSchema, movieEvents, "getAll", () =>
	Effect.gen(function* () {
		const reader = yield* DatabaseReader;
		const { user } = yield* CurrentUser;

		const movieEventsFound = yield* reader
			.table("movieEvents")
			.index("by_user_and_mediaId_and_eventDate", (q) =>
				q.eq("userId", user._id),
			)
			.collect()
			.pipe(Effect.orDie);

		// One read per distinct media doc: the same movie can appear on
		// several event dates, so events share lookups through a map.
		const mediaEntries = yield* Effect.forEach(
			[...new Set(movieEventsFound.map((event) => event.dbMediaId))],
			(id) => reader.table("media").get(id).pipe(Effect.option),
			{ concurrency: "unbounded" },
		);

		const mediaById = new Map(
			mediaEntries.flatMap((entry) =>
				Option.isSome(entry)
					? [[entry.value._id, entry.value] as const]
					: [],
			),
		);

		const groupedByEventDate = new Map<string, CalendarMovieEvent[]>();

		for (const movieEvent of movieEventsFound) {
			const media = mediaById.get(movieEvent.dbMediaId);
			if (!media) {
				continue;
			}

			const movie: CalendarMovieEvent = {
				_id: media._id,
				_creationTime: media._creationTime,
				name: media.name,
				image: media.image,
				releaseYear: media.releaseYear,
				sourceMediaId: media.sourceMediaId,
				type: media.type,
				movieEventId: movieEvent._id,
				eventDate: movieEvent.eventDate,
			};

			const existingGroup =
				groupedByEventDate.get(movieEvent.eventDate) ?? [];

			existingGroup.push(movie);
			groupedByEventDate.set(movieEvent.eventDate, existingGroup);
		}

		return Array.from(groupedByEventDate.entries()).map(
			([eventDate, movies]) => ({
				[eventDate]: movies,
			}),
		);
	}),
);

export default GroupImpl.make(databaseSchema, movieEvents).pipe(
	Layer.provide(RequireUserImpl),
	Layer.provide(add),
	Layer.provide(updateEventDate),
	Layer.provide(remove),
	Layer.provide(getAll),
	GroupImpl.finalize,
);
