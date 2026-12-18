import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import {
	filterMediaViews,
	type FilterMediaView,
	logStatuses,
	mediaTypes,
	type MediaType,
	validStatusesByMediaType,
} from "@/types";
import type { LogStatus } from "@/types";

export const defaultMediaFilters = {
	type: "movie",
	view: "grid",
} satisfies { type: MediaType; view: FilterMediaView };

// The status filter defaults to whatever is "in progress" for the media type.
export const currentStatusByMediaType = {
	book: "reading",
	manga: "reading",
	movie: "watching",
	tv: "watching",
	anime: "watching",
} satisfies Record<MediaType, LogStatus>;

// Resolves the URL status param to a concrete status:
// - absent → the type's in-progress status (watching/reading)
// - a status that doesn't apply to the type → back to the default
type StatusFilterParam = LogStatus;

export const normalizeStatusFilter = (
	type: MediaType,
	status: StatusFilterParam | undefined,
): StatusFilterParam => {
	if (status && validStatusesByMediaType[type].has(status)) {
		return status;
	}

	return currentStatusByMediaType[type];
};

// Views are type-specific, so invalid combinations fall back to the same
// grid default the old store used: calendar belongs to movies, the
// reading log to books.
export function normalizeMediaFilterView(
	type: MediaType,
	view: FilterMediaView,
): FilterMediaView;
export function normalizeMediaFilterView(
	type: MediaType,
	view: FilterMediaView | undefined,
): FilterMediaView | undefined;
export function normalizeMediaFilterView(
	type: MediaType,
	view: FilterMediaView | undefined,
) {
	if (type !== "movie" && view === "calendar") {
		return defaultMediaFilters.view;
	}

	if (type !== "book" && view === "log") {
		return defaultMediaFilters.view;
	}

	return view;
}

// The two calendar views belong to one type each — the movie calendar
// and the book's reading log — but they are the same family: switching
// media types keeps it, landing on the new type's calendar when it has
// one and on the plain list when it doesn't. Grid and list exist for
// every type and always carry over.
export const transitionMediaFilterView = (
	view: FilterMediaView,
	nextType: MediaType,
): FilterMediaView => {
	switch (view) {
		case "calendar":
			return nextType === "movie"
				? "calendar"
				: nextType === "book"
					? "log"
					: "list";
		case "log":
			return nextType === "book"
				? "log"
				: nextType === "movie"
					? "calendar"
					: "list";
		default:
			return view;
	}
};

// The shape the media-filters route validator produces. Every key stays
// optional in the output: an absent `type` means "the profile's default
// media type", which useMediaFilters resolves once the profile loads.
// Filling in the static default here would make the base URL
// indistinguishable from an explicit ?type=movie and pin the library to
// movies. Invalid values catch to absent for the same reason.
export type MediaFiltersSearch = {
	type?: MediaType;
	view?: FilterMediaView;
	status?: LogStatus;
	month?: number;
	year?: number;
};

const mediaFiltersSearchSchema = z
	.object({
		type: z.enum(mediaTypes).optional().catch(undefined),
		view: z.enum(filterMediaViews).optional().catch(undefined),
		status: z.enum(logStatuses).optional().catch(undefined),
		// The calendar grids' browsed month (1–12) and year. Invalid or
		// missing values mean "the current month" — resolved by
		// useCalendarMonthState.
		month: z.coerce
			.number()
			.int()
			.min(1)
			.max(12)
			.optional()
			.catch(undefined),
		year: z.coerce
			.number()
			.int()
			.min(1900)
			.max(2099)
			.optional()
			.catch(undefined),
	})
	.transform(({ type, view, status, month, year }): MediaFiltersSearch => ({
		type,
		// Cross-field normalization only applies when the URL names a type;
		// otherwise useMediaFilters normalizes against the type it resolves.
		view: type ? normalizeMediaFilterView(type, view) : view,
		status: type ? normalizeStatusFilter(type, status) : status,
		month,
		year,
	}));

export const mediaFiltersSearchValidator = zodValidator({
	schema: mediaFiltersSearchSchema,
	input: "input",
	output: "output",
});
