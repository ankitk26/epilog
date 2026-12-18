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
	// Not tied to a route: the hook is consumed by shared chrome (the
	// search sheet) that also renders outside "/_auth/", where the index
	// route has no active match.
	const search = useSearch({ strict: false });
	const navigate = useNavigate();
	const { enabled, defaultMediaType, isReady } = useProfileMediaTypes();

	// The media the app opens with: the profile's default when set and
	// still enabled, otherwise the first enabled type. While the profile
	// loads we cannot know it yet, so the static default applies.
	const openDefault = isReady
		? defaultMediaType && enabled.includes(defaultMediaType)
			? defaultMediaType
			: (enabled[0] ?? defaultMediaFilters.type)
		: defaultMediaFilters.type;

	// While the profile is loading we cannot validate the type yet, so the
	// URL type is used as-is. Once ready, a type disabled in settings is
	// derived away immediately — no wrong-content frame and no redirect.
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
	// Normalizing against the effective type also covers the profile-loading
	// window, where the URL type may be swapped for the first enabled one.
	const status = normalizeStatusFilter(type, search.status);

	// Setters always write the effective type (already normalized against
	// the profile's enabled types), so a pill click can never be reverted
	// by the route validator seeing a status invalid for a stale URL type.
	// Spreading prev keeps the calendar's URL month/year alongside them.
	const setType = (nextType: MediaType) => {
		void navigate({
			replace: true,
			// SAFETY: the hook also runs outside "/_auth/" where no route is
			// active, so navigate cannot infer the target route's search schema.
			search: ((prev: MediaFiltersSearch) => ({
				...prev,
				type: nextType,
				// The view travels with the type switch: the calendar family
				// carries over (movie calendar ↔ book reading log) and
				// unsupported views fall back to the list.
				view: transitionMediaFilterView(
					prev.view ?? defaultMediaFilters.view,
					nextType,
				),
			})) as never,
		});
	};

	const setView = (nextView: FilterMediaView) => {
		void navigate({
			replace: true,
			// SAFETY: see setType.
			search: ((prev: MediaFiltersSearch) => ({
				...prev,
				type,
				view: normalizeMediaFilterView(type, nextView),
				status: normalizeStatusFilter(type, prev.status),
			})) as never,
		});
	};

	const setStatus = (nextStatus: LogStatus) => {
		void navigate({
			replace: true,
			// SAFETY: see setType.
			search: ((prev: MediaFiltersSearch) => ({
				...prev,
				type,
				view: normalizeMediaFilterView(
					type,
					prev.view ?? defaultMediaFilters.view,
				),
				status: nextStatus,
			})) as never,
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
