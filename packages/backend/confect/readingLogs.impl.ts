import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import databaseSchema from "./_generated/schema";
import { DatabaseReader } from "./_generated/services";
import { seedNovemberReadingDemo } from "./lib/readingDemo";
import RequireUserImpl from "./middleware/RequireUser.impl";
import { CurrentUser } from "./middleware/RequireUser.spec";
import readingLogs, { ReadingLogEntry } from "./readingLogs.spec";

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

export default GroupImpl.make(databaseSchema, readingLogs).pipe(
	Layer.provide(RequireUserImpl),
	Layer.provide(getAll),
	Layer.provide(seedNovemberDemo),
	GroupImpl.finalize,
);
