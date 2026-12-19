import { announce, prepareAnnouncements } from "@ui-sdk/core";
import { rubberBand } from "@ui-sdk/core/gesture";
import { useEffect, useRef, useState } from "react";
import { useCalendarMonthState } from "@/hooks/use-calendar-month-state";

export const calendarMonths = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

// Full names, for the day cells' accessible labels.
export const calendarMonthNames = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

export const calendarWeekDays = [
	"Sun",
	"Mon",
	"Tue",
	"Wed",
	"Thu",
	"Fri",
	"Sat",
];

// Matches the transitions the stylesheet puts on the strip and the card
// height; the timer commits the month swap once the slide is done.
export const monthSettleMs = 360;

export type SelectedDate = {
	day: number;
	month: number;
	year: number;
};

export type MonthCell = {
	col: number;
	dateKey: string;
	day: number;
	isCurrentMonth: boolean;
	month: number;
	year: number;
};

export const monthDateKey = (year: number, month: number, day: number) =>
	`${year.toString().padStart(4, "0")}${(month + 1)
		.toString()
		.padStart(2, "0")}${day.toString().padStart(2, "0")}`;

// A grid cell for every square of the month view: leading and trailing
// days of the neighbouring months fill the edges.
export const buildMonthWeeks = (month: number, year: number) => {
	const totalDaysInPreviousMonth = new Date(year, month, 0).getDate();
	const totalDaysInCurrentMonth = new Date(year, month + 1, 0).getDate();
	const firstDayWeekDay = new Date(year, month, 1).getDay();
	const lastDayWeekDay = new Date(year, month + 1, 0).getDay();

	const cells: MonthCell[] = [];

	for (let index = 0; index < firstDayWeekDay; index++) {
		const day = totalDaysInPreviousMonth + index - firstDayWeekDay + 1;
		const edgeMonth = month === 0 ? 11 : month - 1;
		const edgeYear = month === 0 ? year - 1 : year;

		cells.push({
			col: 0,
			dateKey: monthDateKey(edgeYear, edgeMonth, day),
			day,
			isCurrentMonth: false,
			month: edgeMonth,
			year: edgeYear,
		});
	}

	for (let day = 1; day <= totalDaysInCurrentMonth; day++) {
		cells.push({
			col: 0,
			dateKey: monthDateKey(year, month, day),
			day,
			isCurrentMonth: true,
			month,
			year,
		});
	}

	for (let day = 1; day <= 6 - lastDayWeekDay; day++) {
		const edgeMonth = month === 11 ? 0 : month + 1;
		const edgeYear = month === 11 ? year + 1 : year;

		cells.push({
			col: 0,
			dateKey: monthDateKey(edgeYear, edgeMonth, day),
			day,
			isCurrentMonth: false,
			month: edgeMonth,
			year: edgeYear,
		});
	}

	const weekRows: Array<Array<MonthCell & { col: number; row: number }>> = [];
	for (let index = 0; index < cells.length; index += 7) {
		const row = index / 7;
		weekRows.push(
			cells.slice(index, index + 7).map((cell, col) => ({
				...cell,
				col,
				row,
			})),
		);
	}

	return weekRows;
};

export const shiftMonthDateKey = (dateKey: string, days: number) => {
	const date = new Date(
		Number(dateKey.slice(0, 4)),
		Number(dateKey.slice(4, 6)) - 1,
		Number(dateKey.slice(6, 8)),
	);
	date.setDate(date.getDate() + days);
	return monthDateKey(date.getFullYear(), date.getMonth(), date.getDate());
};

// The same date can sit in a hidden panel's edge days; only a live one
// may take focus.
export const firstVisibleCell = (dateKey: string) => {
	const candidates = document.querySelectorAll<HTMLElement>(
		`[data-date="${dateKey}"]`,
	);
	return (
		Array.from(candidates).find(
			(candidate) => !candidate.closest("[inert]"),
		) ?? null
	);
};

// The swipeable month carousel shared by every calendar view: the
// displayed month moves the moment a swipe or button commits, the URL
// follows behind for persistence, and the three month panels ride one
// strip whose height tracks the pull.
export function useMonthCarousel() {
	const today = new Date();
	const currentMonth = today.getMonth();
	const currentYear = today.getFullYear();
	const {
		month: urlMonth,
		year: urlYear,
		setMonthYear,
	} = useCalendarMonthState();

	const [view, setView] = useState({ month: urlMonth, year: urlYear });
	const [selectedDate, setSelectedDate] = useState<SelectedDate>({
		day: today.getDate(),
		month: currentMonth,
		year: currentYear,
	});

	// The three month panels ride one strip that the swipe translates;
	// everything here runs outside React so a drag never re-renders.
	const viewportRef = useRef<HTMLDivElement>(null);
	const stripRef = useRef<HTMLDivElement>(null);
	// How far the live drag has pulled, to know whether a release without
	// a commit has anything to spring back from.
	const lastSwipeRef = useRef<number | null>(null);
	const settlingRef = useRef(false);
	const settleTimerRef = useRef<number | null>(null);
	const settleTargetRef = useRef<{
		month: number;
		year: number;
		focusKey: string | null;
	} | null>(null);
	// The card heights the live drag interpolates between, measured once
	// per pull direction.
	const dragHeightRef = useRef<{
		direction: -1 | 1;
		from: number;
		to: number;
	} | null>(null);

	useEffect(() => {
		// Create the live regions before the first announcement, or
		// screen readers that only notice regions already present miss
		// the first month change.
		prepareAnnouncements(document);
		return () => {
			if (settleTimerRef.current !== null) {
				clearTimeout(settleTimerRef.current);
			}
		};
	}, []);

	// The list below the grid must follow the displayed month: keep today
	// selected in the current month, otherwise the month's first day.
	const selectDefaultDate = (month: number, year: number) => ({
		day:
			month === currentMonth && year === currentYear
				? today.getDate()
				: 1,
		month,
		year,
	});

	// Navigation stops at the current month: future months are not a valid
	// reading target, past months stay reachable for backfills.
	const canGoNextMonth =
		view.year < currentYear ||
		(view.year === currentYear && view.month < currentMonth);

	const previousMonth = view.month === 0 ? 11 : view.month - 1;
	const previousYear = view.month === 0 ? view.year - 1 : view.year;
	const nextMonth = view.month === 11 ? 0 : view.month + 1;
	const nextYear = view.month === 11 ? view.year + 1 : view.year;

	const panelWidth = () => viewportRef.current?.clientWidth ?? 0;

	const setStripX = (x: number) => {
		stripRef.current?.style.setProperty(
			"--calendar-strip-x",
			`${Math.round(x)}px`,
		);
	};

	// The strip's rest position is its natural one: the current month is
	// the only in-flow panel, so clearing the variable centers it.
	const restStrip = () => {
		stripRef.current?.style.removeProperty("--calendar-strip-x");
	};

	// A panel's natural height, measured from its grid — neighbours are
	// clipped by the viewport, but their content still lays out fully.
	const panelHeight = (month: number, year: number) => {
		const panel = stripRef.current?.querySelector<HTMLElement>(
			`[data-panel-month="${year}-${month}"]`,
		);
		return (
			panel
				?.querySelector<HTMLElement>("[role='grid']")
				?.getBoundingClientRect().height ?? 0
		);
	};

	// Grow or shrink the card to the landing month's height while the
	// strip slides, so a taller month's last row is revealed as it
	// arrives instead of being clipped until a jump at the end.
	const animateCardHeight = (targetMonth: number, targetYear: number) => {
		const viewport = viewportRef.current;
		if (!viewport) {
			return;
		}

		const to = panelHeight(targetMonth, targetYear);
		const from = viewport.clientHeight;
		if (to <= 0 || Math.abs(to - from) < 2) {
			return;
		}

		viewport.style.transition =
			"height 0.32s cubic-bezier(0.22, 1, 0.36, 1)";
		viewport.style.height = `${from}px`;
		// Flush the start height so the transition runs from it.
		void viewport.getBoundingClientRect();
		viewport.style.height = `${to}px`;
	};

	const clearCardHeight = () => {
		const viewport = viewportRef.current;
		if (!viewport) {
			return;
		}
		viewport.style.transition = "";
		viewport.style.height = "";
	};

	// A date may live in a neighbour panel's edge days as well, so the
	// focus waits for the live one to exist and ignores the hidden ones.
	// The focus must not scroll the clipped viewport.
	const focusDateCell = (dateKey: string) => {
		let frames = 0;
		const tick = () => {
			const cell = firstVisibleCell(dateKey);
			if (cell) {
				cell.focus({ preventScroll: true });
				return;
			}
			if (frames++ < 10) {
				requestAnimationFrame(tick);
			}
		};
		requestAnimationFrame(tick);
	};

	// Move the view's month, the selected day and the title at once; the
	// URL navigation rides along for persistence.
	const applyMonth = (
		month: number,
		year: number,
		focusKey: string | null = null,
	) => {
		setView({ month, year });
		setSelectedDate(selectDefaultDate(month, year));
		setMonthYear(month, year);
		dragHeightRef.current = null;
		// The h1 sits far from the cell a swipe started on, so say the
		// month the view landed on wherever focus is.
		announce(`${calendarMonths[month]} ${year}`);
		if (focusKey) {
			focusDateCell(focusKey);
		}
	};

	// Once the strip has slid a panel over, the month swaps and the strip
	// returns to its rest offset in the same frame, so the panel that was
	// the neighbour becomes the current one without a jump.
	const commitSettle = () => {
		settleTimerRef.current = null;
		settlingRef.current = false;
		stripRef.current?.removeAttribute("data-settling");
		clearCardHeight();
		const target = settleTargetRef.current;
		settleTargetRef.current = null;
		// A spring back lands on the month already in view: only the
		// strip returns, the selected day stays.
		if (
			target &&
			(target.month !== view.month || target.year !== view.year)
		) {
			applyMonth(target.month, target.year, target.focusKey);
		}
		restStrip();
	};

	// The URL stays the source of truth for everything outside this view
	// — refreshes, back and forward. A swipe's own navigation lands on
	// the month the view already shows, so it is a no-op here; any other
	// landing is an outside change and the view follows it.
	useEffect(() => {
		setView((prev) =>
			prev.month === urlMonth && prev.year === urlYear
				? prev
				: { month: urlMonth, year: urlYear },
		);
	}, [urlMonth, urlYear]);

	const scheduleSettle = () => {
		if (settleTimerRef.current !== null) {
			clearTimeout(settleTimerRef.current);
		}
		settleTimerRef.current = window.setTimeout(commitSettle, monthSettleMs);
	};

	const startSettle = (
		targetMonth: number,
		targetYear: number,
		focusKey: string | null,
	) => {
		settlingRef.current = true;
		settleTargetRef.current = {
			month: targetMonth,
			year: targetYear,
			focusKey,
		};
		stripRef.current?.setAttribute("data-settling", "");
		if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			animateCardHeight(targetMonth, targetYear);
		}
		scheduleSettle();
	};

	const springBack = () => {
		if (settlingRef.current) {
			return;
		}

		startSettle(view.month, view.year, null);
		setStripX(0);
	};

	// One month over, with the strip carrying the view there. Forward
	// stays guarded: future months are not a valid reading target.
	const slideToMonth = (delta: -1 | 1, focusKey: string | null = null) => {
		if (settlingRef.current) {
			return;
		}

		const targetMonth = delta === 1 ? nextMonth : previousMonth;
		const targetYear = delta === 1 ? nextYear : previousYear;
		const width = panelWidth();
		const strip = stripRef.current;

		// Motion turned off, or nowhere to slide in: swap at once.
		if (
			!strip ||
			width === 0 ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
			applyMonth(targetMonth, targetYear, focusKey);
			restStrip();
			return;
		}

		startSettle(targetMonth, targetYear, focusKey);
		// The next month's panel hangs off the strip's right at one panel
		// width, the previous one off the left.
		setStripX(delta === 1 ? -width : width);
	};

	// While the finger drags, the strip follows it one to one from its
	// rest position, and the card's height tracks the pull — a taller
	// neighbour's last row is revealed while it slides instead of
	// staying clipped. Pulling past a neighbour, or toward a month that
	// cannot exist, resists like a rubber band.
	const handleSwipeMove = (offsetX: number) => {
		lastSwipeRef.current = offsetX;
		if (settlingRef.current) {
			return;
		}

		const viewport = viewportRef.current;
		if (!viewport) {
			return;
		}

		const width = panelWidth();
		let x = offsetX;
		if (width > 0 && x > width) {
			x = width + rubberBand(x - width, width);
		} else if (width > 0 && x < -2 * width) {
			x = -2 * width - rubberBand(-2 * width - x, width);
		} else if (width > 0 && !canGoNextMonth && x < 0) {
			x = -rubberBand(-x, width);
		}
		setStripX(x);

		const direction: -1 | 1 = x < 0 ? -1 : 1;
		if (
			!dragHeightRef.current ||
			dragHeightRef.current.direction !== direction
		) {
			dragHeightRef.current = {
				direction,
				from: panelHeight(view.month, view.year),
				to: panelHeight(
					direction === -1 ? nextMonth : previousMonth,
					direction === -1 ? nextYear : previousYear,
				),
			};
		}
		const heights = dragHeightRef.current;
		const progress = width > 0 ? Math.min(Math.abs(x) / width, 1) : 0;
		const height = Math.round(
			heights.from + (heights.to - heights.from) * progress,
		);
		if (Math.abs(height - viewport.clientHeight) > 1) {
			viewport.style.height = `${height}px`;
		}
	};

	const handleSwipeEnd = (direction: -1 | 0 | 1) => {
		lastSwipeRef.current = null;
		dragHeightRef.current = null;
		// The strip is physical: pulling left slides the next month's
		// panel in from the right, pulling right the previous one.
		const delta = direction === 0 ? 0 : direction === 1 ? -1 : 1;
		if (delta === 0 || (delta === 1 && !canGoNextMonth)) {
			springBack();
			return;
		}

		slideToMonth(delta);
	};

	const goToPreviousMonth = () => slideToMonth(-1);
	const goToNextMonth = () => {
		if (canGoNextMonth) {
			slideToMonth(1);
		}
	};

	const goToCurrentMonth = () => {
		if (settlingRef.current) {
			if (settleTimerRef.current !== null) {
				clearTimeout(settleTimerRef.current);
				settleTimerRef.current = null;
			}
			settlingRef.current = false;
			settleTargetRef.current = null;
			stripRef.current?.removeAttribute("data-settling");
			clearCardHeight();
		}

		applyMonth(currentMonth, currentYear);
		restStrip();
	};

	const handleLeaveMonth = (direction: 1 | -1, dateKey: string) => {
		const targetKey = shiftMonthDateKey(dateKey, direction);
		const targetDate = new Date(
			Number(targetKey.slice(0, 4)),
			Number(targetKey.slice(4, 6)) - 1,
			Number(targetKey.slice(6, 8)),
		);

		const targetIsAfterCurrent =
			targetDate.getFullYear() > currentYear ||
			(targetDate.getFullYear() === currentYear &&
				targetDate.getMonth() > currentMonth);

		if (targetIsAfterCurrent) {
			return;
		}

		slideToMonth(direction, targetKey);
	};

	// On load, put the keyboard on today's cell — the arrows start there.
	// The data settling drops focus, so hold it until it has stuck for a
	// beat. Any input from the person cancels it.
	const todayKey = monthDateKey(
		today.getFullYear(),
		today.getMonth(),
		today.getDate(),
	);
	useEffect(() => {
		let frame = 0;
		let cancelled = false;
		let steady = 0;
		const start = performance.now();
		const onInteract = () => {
			cancelled = true;
		};
		const options = { capture: true } as const;
		window.addEventListener("keydown", onInteract, options);
		window.addEventListener("pointerdown", onInteract, options);
		const stop = () => {
			window.removeEventListener("keydown", onInteract, options);
			window.removeEventListener("pointerdown", onInteract, options);
		};
		const tick = () => {
			if (cancelled || performance.now() - start > 10_000) {
				stop();
				return;
			}
			const todayCell = firstVisibleCell(todayKey);
			if (!todayCell) {
				frame = requestAnimationFrame(tick);
				return;
			}
			if (document.activeElement === todayCell) {
				steady += 1;
				if (steady > 30) {
					stop();
					return;
				}
			} else {
				steady = 0;
				todayCell.focus({ preventScroll: true });
			}
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => {
			cancelAnimationFrame(frame);
			stop();
		};
	}, []);

	return {
		today,
		currentMonth,
		currentYear,
		view,
		selectedDate,
		setSelectedDate,
		viewportRef,
		stripRef,
		canGoNextMonth,
		previousMonth,
		previousYear,
		nextMonth,
		nextYear,
		selectDefaultDate,
		applyMonth,
		goToPreviousMonth,
		goToNextMonth,
		goToCurrentMonth,
		handleSwipeMove,
		handleSwipeEnd,
		handleLeaveMonth,
		focusDateCell,
		todayKey,
	};
}
