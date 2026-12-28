import * as Schema from "effect/Schema";

// The canonical literal sets for the media domain. The runtime config in
// `mediaStatuses.ts` is compile-time checked against these, so the API
// schemas and the UI config cannot drift apart.
export const mediaTypes = ["movie", "tv", "anime", "book", "manga"] as const;

export const logStatuses = [
	"interested",
	"tbr",
	"reading",
	"paused",
	"finished",
	"dnf",
	"watchlist",
	"watching",
	"watched",
	"plan_to_watch",
	"waiting",
	"completed",
	"dropped",
] as const;

export const MediaTypeSchema = Schema.Literals(mediaTypes);
export type MediaType = typeof MediaTypeSchema.Type;

export const LogStatusSchema = Schema.Literals(logStatuses);
export type LogStatus = typeof LogStatusSchema.Type;
