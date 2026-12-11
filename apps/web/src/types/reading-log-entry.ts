import type { Id } from "@convex/_generated/dataModel";

export type ReadingLogEntry = {
	readingLogId: Id<"readingLogs">;
	dbMediaId: Id<"media">;
	pages: number;
	name: string;
	image?: string | null;
	creator?: string | null;
	eventDate: string;
};
