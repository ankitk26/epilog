import type { Id } from "@convex/_generated/dataModel";
import type { LibraryLog } from "@/lib/book-progress";
import type { ReadingLogEntry } from "@/types/reading-log-entry";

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
				pagesRead: (day + 1) * perDay + Math.min(day + 1, remainder),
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
