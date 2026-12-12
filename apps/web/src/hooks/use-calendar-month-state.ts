import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";

// Calendar month/year state lives in the URL (1-based month, four-digit
// year) so a browsed month survives refreshes and tab switches. Without
// params the current month applies. A URL month after the current one
// falls back to the current month — future months are not a valid
// reading target, matching the grids' next-month guard.
export function useCalendarMonthState() {
	const search = useSearch({ strict: false });
	const navigate = useNavigate();

	const today = new Date();
	const urlMonth = search.month;
	const urlYear = search.year;

	const urlIsAfterCurrent =
		urlYear !== undefined &&
		(urlYear > today.getFullYear() ||
			(urlYear === today.getFullYear() &&
				(urlMonth ?? today.getMonth() + 1) >
					today.getMonth() + 1));

	const month = urlIsAfterCurrent
		? today.getMonth()
		: ((urlMonth ?? today.getMonth() + 1) - 1);
	const year = urlIsAfterCurrent
		? today.getFullYear()
		: (urlYear ?? today.getFullYear());

	const setMonthYear = useCallback(
		(nextMonth: number, nextYear: number) => {
			void navigate({
				replace: true,
				// SAFETY: the grids render inside "/_auth/" routes whose
				// search schema accepts month/year, but navigate cannot
				// infer the target route's search schema here. The runtime
				// prev carries every current param — spreading it keeps
				// the filters alongside the calendar's month/year.
				search: ((prev: { month?: number; year?: number }) => ({
					...prev,
					month: nextMonth + 1,
					year: nextYear,
				})) as never,
			});
		},
		[navigate],
	);

	return { month, year, setMonthYear };
}
