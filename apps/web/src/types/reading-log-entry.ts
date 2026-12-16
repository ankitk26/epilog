import type { Id } from "@convex/_generated/dataModel";

export type ReadingLogEntry = {
	readingLogId: Id<"readingLogs">;
	dbMediaId: Id<"media">;
	// The pages read that day, derived from the position below.
	pages: number;
	// The position the user asserted for the day ("pages read up to it").
	// The dialogs prefill and edit through it.
	pagesRead?: number;
	name: string;
	image?: string | null;
	creator?: string | null;
	eventDate: string;
};
