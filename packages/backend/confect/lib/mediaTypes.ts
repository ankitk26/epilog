import * as Schema from "effect/Schema";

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
