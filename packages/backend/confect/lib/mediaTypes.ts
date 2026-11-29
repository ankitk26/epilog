import * as Schema from "effect/Schema";

// Effect Schema definitions for the media domain. The literal sets must stay
// in sync with the runtime config in `mediaStatuses.ts`.
export const MediaTypeSchema = Schema.Literals([
	"anime",
	"movie",
	"tv",
	"book",
	"manga",
] as const);
export type MediaType = typeof MediaTypeSchema.Type;

export const LogStatusSchema = Schema.Literals([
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
] as const);
export type LogStatus = typeof LogStatusSchema.Type;
