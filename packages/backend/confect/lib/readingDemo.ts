import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { Id } from "../_generated/id";
import type { DatabaseReader, DatabaseWriter } from "../_generated/services";

type Reader = typeof DatabaseReader.Service;
type Writer = typeof DatabaseWriter.Service;

type DemoBook = {
	creator: string;
	image: string;
	name: string;
	pageCount: number;
	releaseYear: number;
	// The November 2026 dates and page counts to place.
	sessions: Array<{ day: number; pages: number }>;
	sourceMediaId: string;
};

const demoBooks: DemoBook[] = [
	{
		creator: "Brandon Sanderson",
		image: "https://covers.openlibrary.org/b/id/14658316-L.jpg",
		name: "The Way of Kings",
		pageCount: 1007,
		releaseYear: 2010,
		sessions: [
			{ day: 1, pages: 112 },
			{ day: 2, pages: 98 },
			{ day: 3, pages: 87 },
			{ day: 4, pages: 120 },
			{ day: 5, pages: 105 },
			{ day: 6, pages: 131 },
			{ day: 7, pages: 140 },
			{ day: 8, pages: 214 },
		],
		sourceMediaId: "ol:book:/works/OL15358691W",
	},
	{
		creator: "Patrick Rothfuss",
		image: "https://covers.openlibrary.org/b/id/11480483-L.jpg",
		name: "The Name of the Wind",
		pageCount: 662,
		releaseYear: 2007,
		sessions: [
			{ day: 10, pages: 66 },
			{ day: 11, pages: 58 },
			{ day: 12, pages: 72 },
			{ day: 14, pages: 61 },
			{ day: 15, pages: 64 },
			{ day: 16, pages: 70 },
			{ day: 17, pages: 59 },
			{ day: 19, pages: 68 },
			{ day: 20, pages: 57 },
			{ day: 22, pages: 54 },
			{ day: 23, pages: 33 },
		],
		sourceMediaId: "ol:book:/works/OL8479867W",
	},
	{
		creator: "Madeline Miller",
		image: "https://covers.openlibrary.org/b/id/8739376-L.jpg",
		name: "Circe",
		pageCount: 416,
		releaseYear: 2018,
		sessions: [
			{ day: 23, pages: 89 },
			{ day: 24, pages: 104 },
			{ day: 25, pages: 78 },
			{ day: 26, pages: 70 },
			{ day: 27, pages: 75 },
		],
		sourceMediaId: "ol:book:/works/OL18012166W",
	},
	{
		creator: "Andy Weir",
		image: "https://covers.openlibrary.org/b/id/11200092-L.jpg",
		name: "Project Hail Mary",
		pageCount: 496,
		releaseYear: 2021,
		sessions: [
			{ day: 28, pages: 120 },
			{ day: 29, pages: 134 },
			{ day: 30, pages: 142 },
		],
		sourceMediaId: "ol:book:/works/OL21745884W",
	},
];

// Fills one user's November 2026 with a believable month of reading so
// the log view can be tried without history. Idempotent: skips users who
// already have November sessions. Demo-only scaffolding — remove once
// real data exists.
export const seedNovemberReadingDemo = (
	reader: Reader,
	writer: Writer,
	user: { _id: Id<"users"> },
): Effect.Effect<"Seeded" | "Already seeded"> =>
	Effect.gen(function* () {
		const existingSession = yield* reader
			.table("readingLogs")
			.index("by_user_and_eventDate", (q) =>
				q
					.eq("userId", user._id)
					.gte("eventDate", "20261101")
					.lte("eventDate", "20261130"),
			)
			.first()
			.pipe(Effect.orDie);

		if (Option.isSome(existingSession)) {
			return "Already seeded" as const;
		}

		for (const book of demoBooks) {
			const existingMedia = yield* reader
				.table("media")
				.index("by_sourceId", (q) =>
					q.eq("sourceMediaId", book.sourceMediaId),
				)
				.first()
				.pipe(Effect.orDie);

			const mediaId = Option.isSome(existingMedia)
				? existingMedia.value._id
				: yield* writer
						.table("media")
						.insert({
							creator: book.creator,
							image: book.image,
							name: book.name,
							releaseYear: book.releaseYear,
							sourceMediaId: book.sourceMediaId,
							type: "book",
						})
						.pipe(Effect.orDie);

			const existingLog = yield* reader
				.table("logs")
				.index("by_user_and_mediaId", (q) =>
					q.eq("userId", user._id).eq("dbMediaId", mediaId),
				)
				.first()
				.pipe(Effect.orDie);

			if (Option.isNone(existingLog)) {
				const sessionPages = book.sessions.reduce(
					(sum, session) => sum + session.pages,
					0,
				);

				// The finished books read their totals; the reading ones sit
				// mid-book, mirroring a real library state. The seeded base is
				// zero — the computed position derives from the sessions.
				const isFinished = sessionPages >= book.pageCount;

				yield* writer
					.table("logs")
					.insert({
						dbMediaId: mediaId,
						status: isFinished ? "finished" : "reading",
						updatedTime: Date.now(),
						userId: user._id,
						pageCount: book.pageCount,
						seededPagesRead: 0,
						mediaName: book.name,
						mediaImage: book.image,
						mediaReleaseYear: book.releaseYear,
						mediaCreator: book.creator,
						mediaType: "book",
						mediaSourceMediaId: book.sourceMediaId,
					})
					.pipe(Effect.orDie);
			}

			// The seeded base is zero, so each row's position is the
			// running page total.
			let sessionPosition = 0;

			yield* Effect.forEach(
				book.sessions,
				(session) => {
					// Each row asserts where the reader was by that day, so the
					// day's own pages derive from the one before.
					sessionPosition += session.pages;

					return writer.table("readingLogs").insert({
						dbMediaId: mediaId,
						eventDate: `202611${session.day.toString().padStart(2, "0")}`,
						pagesRead: sessionPosition,
						updatedAt: Date.now(),
						userId: user._id,
					});
				},
				{ concurrency: 1 },
			).pipe(Effect.orDie);
		}

		return "Seeded" as const;
	});
