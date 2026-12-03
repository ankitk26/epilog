"use client";

import { createParts } from "@ui-sdk/react/primitive";
import { calendarGrid } from "./calendar-grid";

const {
	Root: CalendarGrid,
	Row: CalendarGridRow,
	Day: CalendarGridDay,
} = createParts(calendarGrid, {
	root: "div",
	row: "div",
	day: "div",
});

export { CalendarGrid, CalendarGridDay, CalendarGridRow };
