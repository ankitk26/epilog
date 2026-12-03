"use client";

import { createParts } from "@ui-sdk/react/primitive";
import { dayPills } from "./day-pills";

const { Root: DayPills, Pill: DayPill } = createParts(dayPills, {
	root: "div",
	pill: "button",
});

export { DayPill, DayPills };
