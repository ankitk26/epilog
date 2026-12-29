import { useNavigate, useSearch } from "@tanstack/react-router";
import { useProfileMediaTypes } from "@/hooks/use-profile-media-types";
import {
	defaultMediaFilters,
	normalizeMediaFilterView,
	normalizeStatusFilter,
	transitionMediaFilterView,
	type MediaFiltersSearch,
} from "@/lib/media-filters";
import type { FilterMediaView, LogStatus, MediaType } from "@/types";

export function useMediaFilters() {
	const search = useSearch({ strict: false });
	const navigate = useNavigate();
	const { enabled, defaultMediaType, isReady } = useProfileMediaTypes();

	const openDefault = isReady
		? defaultMediaType && enabled.includes(defaultMediaType)
			? defaultMediaType
			: (enabled[0] ?? defaultMediaFilters.type)
		: defaultMediaFilters.type;

	const urlType = search.type;
	const type = isReady
		? urlType && enabled.includes(urlType)
			? urlType
			: openDefault
		: (urlType ?? openDefault);
	const view = normalizeMediaFilterView(
		type,
		search.view ?? defaultMediaFilters.view,
	);
	const status = normalizeStatusFilter(type, search.status);

	const withCalendarParams = (
		prev: MediaFiltersSearch,
		view: FilterMediaView,
	): MediaFiltersSearch => {
		const next = { ...prev };

		if (view !== "calendar" && view !== "log") {
			delete next.month;
			delete next.year;
		}

		return next;
	};

	const setType = (nextType: MediaType) => {
		void navigate({
			replace: true,
			// SAFETY: the hook also runs outside "/_auth/" where no route is
			// active, so navigate cannot infer the target route's search schema.
			search: ((prev: MediaFiltersSearch) => {
				const view = transitionMediaFilterView(
					prev.view ?? defaultMediaFilters.view,
					nextType,
				);

				return withCalendarParams(
					{ ...prev, type: nextType, view },
					view,
				);
			}) as never,
		});
	};

	const setView = (nextView: FilterMediaView) => {
		void navigate({
			replace: true,
			// SAFETY: see setType.
			search: ((prev: MediaFiltersSearch) => {
				const view = normalizeMediaFilterView(type, nextView);

				return withCalendarParams(
					{
						...prev,
						type,
						view,
						status: normalizeStatusFilter(type, prev.status),
					},
					view,
				);
			}) as never,
		});
	};

	const setStatus = (nextStatus: LogStatus) => {
		void navigate({
			replace: true,
			// SAFETY: see setType.
			search: ((prev: MediaFiltersSearch) => {
				const view = normalizeMediaFilterView(
					type,
					prev.view ?? defaultMediaFilters.view,
				);

				return withCalendarParams(
					{
						...prev,
						type,
						view,
						status: nextStatus,
					},
					view,
				);
			}) as never,
		});
	};

	return {
		type,
		view,
		status,
		setType,
		setView,
		setStatus,
	};
}
