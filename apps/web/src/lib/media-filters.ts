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

export const currentStatusByMediaType = {
	book: "reading",
	manga: "reading",
	movie: "watching",
	tv: "watching",
	anime: "watching",
} satisfies Record<MediaType, LogStatus>;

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
