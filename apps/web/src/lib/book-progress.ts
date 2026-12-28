import type { api } from "@convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

// One row of the library's api.logs.all payload: the type every view and
// dialog that consumes the library list derives from.
export type LibraryLog = FunctionReturnType<typeof api.logs.all>[0];

export function getBookProgress(log: LibraryLog) {
	if (
		log.metadata.type !== "book" ||
		(log.status !== "reading" && log.status !== "paused")
	) {
		return null;
	}

	const total = log.pageCount ?? 0;
	if (total <= 0) return null;

	const read = Math.min(log.pagesRead ?? 0, total);
	const percent = Math.round((read / total) * 100);

	return { total, read, percent };
}
