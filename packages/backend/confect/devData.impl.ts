import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import devData from "./devData.spec";
import { seedNovemberReadingDemo } from "./lib/readingDemo";

// The library entries the demo seed created, by their source media ids.
const demoSourceMediaIds = [
	"ol:book:/works/OL15358691W",
	"ol:book:/works/OL8479867W",
	"ol:book:/works/OL18012166W",
	"ol:book:/works/OL21745884W",
];

const DEMO_MONTH_PREFIX = "202611";

const seedReadingDemo = FunctionImpl.make(
	databaseSchema,
	devData,
	"seedReadingDemo",
	() =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;

			const users = yield* reader
				.table("users")
				.index("by_creation_time")
				.collect()
				.pipe(Effect.orDie);

			const results = yield* Effect.forEach(
				users,
				(user) => seedNovemberReadingDemo(reader, writer, user),
				{ concurrency: 1 },
			).pipe(Effect.orDie);

			return results.includes("Seeded")
				? ("Seeded" as const)
				: ("Already seeded" as const);
		}),
);

const listUsers = FunctionImpl.make(databaseSchema, devData, "listUsers", () =>
	Effect.gen(function* () {
		const reader = yield* DatabaseReader;

		const users = yield* reader
			.table("users")
			.index("by_creation_time")
			.collect()
			.pipe(Effect.orDie);

		return users.map((user) => ({
			authId: user.authId,
			...(user.email !== undefined && { email: user.email }),
		}));
	}),
);

const clearReadingDemo = FunctionImpl.make(
	databaseSchema,
	devData,
	"clearReadingDemo",
	() =>
		Effect.gen(function* () {
			const reader = yield* DatabaseReader;
			const writer = yield* DatabaseWriter;

			const users = yield* reader
				.table("users")
				.index("by_creation_time")
				.collect()
				.pipe(Effect.orDie);

			let removed = 0;

			// The demo sessions: every November 2026 row, for every user.
			for (const user of users) {
				const sessions = yield* reader
					.table("readingLogs")
					.index("by_user_and_eventDate", (q) =>
						q
							.eq("userId", user._id)
							.gte("eventDate", `${DEMO_MONTH_PREFIX}01`)
							.lte("eventDate", `${DEMO_MONTH_PREFIX}31`),
					)
					.collect()
					.pipe(Effect.orDie);

				for (const session of sessions) {
					yield* writer.table("readingLogs").delete(session._id);
				}
				removed += sessions.length;
			}

			// The demo library entries: the seeded books. A log survives only
			// when it has sessions outside the demo month, i.e. someone read
			// the book for real.
			for (const sourceMediaId of demoSourceMediaIds) {
				const media = yield* reader
					.table("media")
					.index("by_sourceId", (q) =>
						q.eq("sourceMediaId", sourceMediaId),
					)
					.first()
					.pipe(Effect.orDie);

				if (Option.isNone(media)) {
					continue;
				}

				for (const user of users) {
					const log = yield* reader
						.table("logs")
						.index("by_user_and_mediaId", (q) =>
							q
								.eq("userId", user._id)
								.eq("dbMediaId", media.value._id),
						)
						.first()
						.pipe(Effect.orDie);

					if (Option.isNone(log)) {
						continue;
					}

					const sessions = yield* reader
						.table("readingLogs")
						.index("by_user_and_mediaId_and_eventDate", (q) =>
							q
								.eq("userId", user._id)
								.eq("dbMediaId", media.value._id),
						)
						.collect()
						.pipe(Effect.orDie);

					const hasRealSessions = sessions.some(
						(session) =>
							!session.eventDate.startsWith(DEMO_MONTH_PREFIX),
					);

					if (hasRealSessions) {
						continue;
					}

					yield* writer.table("logs").delete(log.value._id);
					removed += 1;
				}

				const remainingLog = yield* reader
					.table("logs")
					.index("by_media_and_status", (q) =>
						q.eq("dbMediaId", media.value._id),
					)
					.first()
					.pipe(Effect.orDie);

				if (Option.isNone(remainingLog)) {
					yield* writer.table("media").delete(media.value._id);
				}
			}

			return removed > 0
				? ("Cleared" as const)
				: ("Nothing to clear" as const);
		}),
);

export default GroupImpl.make(databaseSchema, devData).pipe(
	Layer.provide(seedReadingDemo),
	Layer.provide(listUsers),
	Layer.provide(clearReadingDemo),
	GroupImpl.finalize,
);
