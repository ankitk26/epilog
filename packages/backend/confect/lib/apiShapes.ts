// The wire shapes the web app consumes, re-exported from the API specs
// that define them: each spec's Effect Schema stays the single source of
// truth, and the frontend imports these through its @/types shims.
export type { CalendarMovieEvent } from "../movieEvents.spec";
export type { ReadingLogEntry } from "../readingLogs.spec";
