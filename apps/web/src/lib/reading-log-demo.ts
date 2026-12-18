import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import type { ReadingLogEntry } from "@/types/reading-log-entry";

type LibraryLog = FunctionReturnType<typeof api.logs.all>[0];

// Demo-only preview: builds November 2026 from the library's own
// finished/reading books, so the calendar can be tried before real
// history exists and shows exactly the covers the library shows.
// Remove once the view runs on real data.

// Each book claims an exact range of November, arranged so several days
// carry concurrent reading: days 4–8 two books, days 13–14 three, days
// 15–23 two.
const dayRanges = [
	{ from: 1, to: 8 },
	{ from: 4, to: 14 },
	{ from: 12, to: 27 },
	{ from: 13, to: 23 },
];

export const buildDemoReadingLogGroups = (
	logs: readonly LibraryLog[],
): Array<Record<string, ReadingLogEntry[]>> => {
	const demoBooks = logs
		.filter(
			(log) =>
				log.metadata.type === "book" &&
				(log.status === "finished" || log.status === "reading"),
		)
		.map((log) => ({
			log,
			total: log.pagesRead ?? log.pageCount ?? 0,
		}))
		.filter(({ total }) => total > 0)
		.slice(0, dayRanges.length);

	const groupsByDate = new Map<string, ReadingLogEntry[]>();

	demoBooks.forEach(({ log, total }, index) => {
		const range = dayRanges[index];
		if (!range) {
			return;
		}

		// One session on every day of the book's range, pages split evenly.
		const days = range.to - range.from + 1;
		const perDay = Math.max(1, Math.floor(total / days));
		const remainder = total - perDay * days;

		for (let day = 0; day < days; day++) {
			const eventDate = `202611${(range.from + day)
				.toString()
				.padStart(2, "0")}`;

			// SAFETY: demo ids never reach the backend, so any unique string
			// stands in for the generated readingLogs document id.
			const readingLogId = `demo:${index}-${day}` as Id<"readingLogs">;

			const entry: ReadingLogEntry = {
				readingLogId,
				dbMediaId: log.dbMediaId,
				pages: perDay + (day < remainder ? 1 : 0),
				// The running position, like real sessions carry, so the
				// "Total so far" mode shows a growing number instead of
				// falling back to the day's count.
				pagesRead:
					(day + 1) * perDay + Math.min(day + 1, remainder),
				name: log.metadata.name,
				image: log.customImage ?? log.metadata.image,
				creator: log.metadata.creator,
				eventDate,
			};

			const group = groupsByDate.get(eventDate) ?? [];
			group.push(entry);
			groupsByDate.set(eventDate, group);
		}
	});

	return Array.from(groupsByDate.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([eventDate, entries]) => ({ [eventDate]: entries }));
};
