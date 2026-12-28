// The reading log entry shape lives on the backend API spec;
// re-exporting it keeps the spec's Effect Schema the single source of
// truth.
export type { ReadingLogEntry } from "@backend/apiShapes";
