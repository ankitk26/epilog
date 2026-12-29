import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";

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
				(urlMonth ?? today.getMonth() + 1) > today.getMonth() + 1));

	const month = urlIsAfterCurrent
		? today.getMonth()
		: (urlMonth ?? today.getMonth() + 1) - 1;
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
