import { convexQuery } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { rubberBand } from "@ui-sdk/core/gesture";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import {
	CalendarGrid,
	CalendarGridRow,
} from "@/components/calendar-grid-parts";
import { useCalendarMonthState } from "@/hooks/use-calendar-month-state";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { useIsMobile } from "@/hooks/use-mobile";
import type { CalendarMovieEvent } from "@/types/calendar-movie-event";
import MovieCalendarAddEventDialog from "./movie-calendar-add-event-dialog";
import MovieCalendarDayCell from "./movie-calendar-day-cell";
import MovieCalendarDayDetailsDialog from "./movie-calendar-day-details-dialog";
import MovieCalendarMobileDayEventsList from "./movie-calendar-mobile-day-events-list";

const months = [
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

const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Matches the transition the stylesheet puts on the strip; the timer
// commits the month swap once the slide is done.
const SETTLE_MS = 360;

type MonthCell = {
	col: number;
	dateKey: string;
	day: number;
	isCurrentMonth: boolean;
	month: number;
	year: number;
};

const getEventDateKey = (year: number, month: number, day: number) =>
	`${year.toString().padStart(4, "0")}${(month + 1)
		.toString()
		.padStart(2, "0")}${day.toString().padStart(2, "0")}`;

// A grid cell for every square of the month view: leading and trailing
// days of the neighbouring months fill the edges.
const buildMonthWeeks = (month: number, year: number) => {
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
			dateKey: getEventDateKey(edgeYear, edgeMonth, day),
			day,
			isCurrentMonth: false,
			month: edgeMonth,
			year: edgeYear,
		});
	}

	for (let day = 1; day <= totalDaysInCurrentMonth; day++) {
		cells.push({
			col: 0,
			dateKey: getEventDateKey(year, month, day),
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
			dateKey: getEventDateKey(edgeYear, edgeMonth, day),
			day,
			isCurrentMonth: false,
			month: edgeMonth,
			year: edgeYear,
		});
	}

	const weekRows: Array<Array<MonthCell & { col: number }>> = [];
	for (let index = 0; index < cells.length; index += 7) {
		weekRows.push(
			cells.slice(index, index + 7).map((cell, col) => ({
				...cell,
				col,
			})),
		);
	}

	return weekRows;
};

const shiftDateKey = (dateKey: string, days: number) => {
	const date = new Date(
		Number(dateKey.slice(0, 4)),
		Number(dateKey.slice(4, 6)) - 1,
		Number(dateKey.slice(6, 8)),
	);
	date.setDate(date.getDate() + days);
	return getEventDateKey(date.getFullYear(), date.getMonth(), date.getDate());
};

// The neighbour months stay in the page, so the same date can appear in
// a hidden panel's edge days; only the live one may take focus.
const firstVisibleCell = (dateKey: string) => {
	const candidates = document.querySelectorAll<HTMLElement>(
		`[data-date="${dateKey}"]`,
	);
	return (
		Array.from(candidates).find(
			(candidate) => !candidate.closest("[inert]"),
		) ?? null
	);
};

export default function MovieCalendarMonthGrid() {
	const today = new Date();
	const currentMonth = today.getMonth();
	const currentYear = today.getFullYear();
	const isMobile = useIsMobile();

	// Month and year live in the URL so a browsed month survives
	// refreshes and tab switches; without params the current month.
	const {
		month: selectedMonth,
		year: selectedYear,
		setMonthYear,
	} = useCalendarMonthState();
	const [selectedDate, setSelectedDate] = useState<{
		day: number;
		month: number;
		year: number;
	}>({
		day: today.getDate(),
		month: currentMonth,
		year: currentYear,
	});
	const [addMovieDate, setAddMovieDate] = useState<{
		day: number;
		month: number;
		year: number;
	} | null>(null);
	const [detailsDate, setDetailsDate] = useState<{
		day: number;
		month: number;
		year: number;
	} | null>(null);
	const [addCameFromDetails, setAddCameFromDetails] = useState(false);
	// The month the strip, title and events list show. It moves the
	// moment a swipe or button commits; the URL follows behind for
	// persistence, so the router's roundtrip never holds the view back.
	const [view, setView] = useState({
		month: selectedMonth,
		year: selectedYear,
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

	useEffect(
		() => () => {
			if (settleTimerRef.current !== null) {
				clearTimeout(settleTimerRef.current);
			}
		},
		[],
	);

	const handleAddMovieFromDetails = () => {
		if (!detailsDate) {
			return;
		}

		setAddMovieDate(detailsDate);
		setAddCameFromDetails(true);
		setDetailsDate(null);
	};

	const handleBackFromAdd = () => {
		if (!addMovieDate) {
			return;
		}

		setAddMovieDate(null);

		// Arriving from a day's details returns there.
		if (addCameFromDetails) {
			setDetailsDate(addMovieDate);
			setAddCameFromDetails(false);
		}
	};

	useDialogHistory(
		!!detailsDate,
		() => setDetailsDate(null),
		"calendar-day-details",
	);
	// The back history closes the add dialog exactly like its own back
	// arrow, so a back press from the add flow also returns to the day's
	// details when it came from there.
	useDialogHistory(!!addMovieDate, handleBackFromAdd, "calendar-add-event");
	const { data: movieCalendarEvents = [] } = useQuery(
		convexQuery(api.movieEvents.getAll),
	);

	const movieCalendarEventsByDate = new Map<string, CalendarMovieEvent[]>();

	// SAFETY: the generated Convex query returns the getAll event-group shape.
	for (const eventGroup of movieCalendarEvents as FunctionReturnType<
		typeof api.movieEvents.getAll
	>) {
		const [eventDate, movies] = Object.entries(eventGroup)[0] ?? [];

		if (!eventDate || !movies) {
			continue;
		}

		// SAFETY: the generated event payload stores each date value as movie events.
		movieCalendarEventsByDate.set(
			eventDate,
			movies as CalendarMovieEvent[],
		);
	}

	// Navigation stops at the current month: future months are not a valid
	// reading target, past months stay reachable for backfills.
	const canGoNextMonth =
		view.year < currentYear ||
		(view.year === currentYear && view.month < currentMonth);

	const previousMonth = view.month === 0 ? 11 : view.month - 1;
	const previousYear = view.month === 0 ? view.year - 1 : view.year;
	const nextMonth = view.month === 11 ? 0 : view.month + 1;
	const nextYear = view.month === 11 ? view.year + 1 : view.year;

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
		return panel?.querySelector<HTMLElement>("[role='grid']")
			?.getBoundingClientRect().height ?? 0;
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
		void viewport.offsetHeight;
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
			prev.month === selectedMonth && prev.year === selectedYear
				? prev
				: { month: selectedMonth, year: selectedYear },
		);
	}, [selectedMonth, selectedYear]);

	const scheduleSettle = () => {
		if (settleTimerRef.current !== null) {
			clearTimeout(settleTimerRef.current);
		}
		settleTimerRef.current = window.setTimeout(commitSettle, SETTLE_MS);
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
		if (
			!window.matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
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

	// On load, put the keyboard on today's cell — the arrows start there.
	// The data settling remounts the grid once and drops focus, so hold it
	// until it has stuck for a beat. Any input from the person cancels it.
	const todayKey = getEventDateKey(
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

	const handleLeaveMonth = (direction: 1 | -1, dateKey: string) => {
		const targetKey = shiftDateKey(dateKey, direction);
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

	const currentWeeks = buildMonthWeeks(view.month, view.year);
	const currentCells = currentWeeks.flat();

	const handleDayActivate = (dateKey: string) => {
		const cell = currentCells.find(
			(candidate) => candidate.dateKey === dateKey,
		);
		if (!cell) return;

		// On mobile: select the day to show events below (and highlight the cell)
		// On desktop: open the day's details, or the add flow when nothing
		// was logged yet.
		if (isMobile) {
			handleSelectDate(cell.day, cell.month, cell.year);
		} else if (
			(movieCalendarEventsByDate.get(dateKey) ?? []).length === 0
		) {
			handleAddMovie(cell.day, cell.month, cell.year);
			setAddCameFromDetails(false);
		} else {
			setDetailsDate({
				day: cell.day,
				month: cell.month,
				year: cell.year,
			});
		}
	};

	const getSelectedDateEvents = (): CalendarMovieEvent[] => {
		if (!selectedDate) return [];
		return (
			movieCalendarEventsByDate.get(
				getEventDateKey(
					selectedDate.year,
					selectedDate.month,
					selectedDate.day,
				),
			) ?? []
		);
	};

	const handleSelectDate = (day: number, month: number, year: number) => {
		setSelectedDate({ day, month, year });
	};

	const isDateSelected = (day: number, month: number, year: number) => {
		if (!selectedDate) return false;
		return (
			selectedDate.day === day &&
			selectedDate.month === month &&
			selectedDate.year === year
		);
	};

	const handleAddMovie = (day: number, month: number, year: number) => {
		setAddMovieDate({ day, month, year });
	};

	const detailsEvents = detailsDate
		? (movieCalendarEventsByDate.get(
				getEventDateKey(
					detailsDate.year,
					detailsDate.month,
					detailsDate.day,
				),
			) ?? [])
		: [];

	// One month of the strip: its own keyboard grid, made inert whenever
	// it is not the month in view. The current month is the strip's only
	// in-flow child so the card hugs its rows; the neighbours hang off
	// the sides at full width.
	const renderMonthPanel = (
		month: number,
		year: number,
		place: "previous" | "current" | "next",
	) => {
		const weekRows = buildMonthWeeks(month, year);
		const placeClass =
			place === "current"
				? "relative w-full"
				: place === "previous"
					? "absolute top-0 right-full w-full"
					: "absolute top-0 left-full w-full";

		// Tabbing into the grid starts the navigation on today's cell.
		let initialCell: { row: number; col: number } | null = null;
		weekRows.forEach((week, row) => {
			for (const cell of week) {
				if (cell.dateKey === todayKey) {
					initialCell = { row, col: cell.col };
				}
			}
		});

		return (
			<div
				aria-hidden={place === "current" ? undefined : true}
				className={placeClass}
				data-panel-month={`${year}-${month}`}
				inert={place === "current" ? undefined : true}
				key={`${year}-${month}`}
			>
				<CalendarGrid
					aria-label={`${months[month]} ${year} calendar`}
					className="grid touch-pan-y grid-cols-7 gap-1 select-none sm:gap-2"
					data-calendar-grid=""
					dateAt={(cell) =>
						weekRows[cell.row]?.[cell.col]?.dateKey ?? null
					}
					initialCell={initialCell}
					onDayActivate={handleDayActivate}
					onLeaveMonth={handleLeaveMonth}
					onSwipeEnd={handleSwipeEnd}
					onSwipeMove={handleSwipeMove}
					rows={weekRows.length}
				>
					{weekRows.map((week, row) => (
						<CalendarGridRow
							className="contents"
							key={`week-${row}`}
						>
							{week.map((cell) => (
								<MovieCalendarDayCell
									col={cell.col}
									dateKey={cell.dateKey}
									events={
										movieCalendarEventsByDate.get(
											cell.dateKey,
										) ?? []
									}
									isCurrentMonth={cell.isCurrentMonth}
									isSelected={isDateSelected(
										cell.day,
										cell.month,
										cell.year,
									)}
									key={cell.dateKey}
									label={cell.day}
									month={cell.month}
									onActivate={handleDayActivate}
									row={row}
									year={cell.year}
								/>
							))}
						</CalendarGridRow>
					))}
				</CalendarGrid>
			</div>
		);
	};

	return (
		<div className="col-span-12 flex h-full flex-col gap-6">
			<div className="flex flex-wrap items-center justify-between gap-3 pb-2">
				<div className="flex items-center gap-1">
					<Button
						size={isMobile ? "sm" : "default"}
						variant="outline"
						onClick={goToCurrentMonth}
					>
						Current month
					</Button>
					<Button
						size={isMobile ? "icon-sm" : "icon"}
						variant="outline"
						onClick={goToPreviousMonth}
					>
						<CaretLeftIcon />
					</Button>
					<Button
						disabled={!canGoNextMonth}
						size={isMobile ? "icon-sm" : "icon"}
						variant="outline"
						onClick={goToNextMonth}
					>
						<CaretRightIcon />
					</Button>
				</div>

				<h1 className="display-serif order-first px-0 text-3xl text-foreground sm:order-none">
					{months[view.month]} {view.year}
				</h1>
			</div>

			<div className="rounded-xl bg-card/40 p-2 sm:p-3">
				{/* The weekday strip stays put; only the months slide under
				    it, the way a paper calendar flips beneath its binding. */}
				<div className="grid grid-cols-7 gap-1 sm:gap-2">
					{weekDays.map((weekDay) => (
						<span
							className="label-mono col-span-1 mb-2 text-center sm:mb-4"
							key={weekDay}
						>
							{weekDay}
						</span>
					))}
				</div>

				{/* clip, not hidden: a hidden scroller still moves for
				    programmatic focus, and that shift was the mislaid
				    months. */}
				<div className="overflow-clip" ref={viewportRef}>
					<div
						className="relative w-full"
						data-calendar-strip=""
						ref={stripRef}
					>
						{renderMonthPanel(
							previousMonth,
							previousYear,
							"previous",
						)}
						{renderMonthPanel(view.month, view.year, "current")}
						{renderMonthPanel(nextMonth, nextYear, "next")}
					</div>
				</div>
			</div>

			{/* Mobile Events List - Shows below calendar on mobile screens */}
			<MovieCalendarMobileDayEventsList
				selectedDate={selectedDate}
				events={getSelectedDateEvents()}
			/>

			{/* Desktop: Add Movie Dialog */}
			{addMovieDate && (
				<MovieCalendarAddEventDialog
					day={addMovieDate.day}
					month={addMovieDate.month}
					year={addMovieDate.year}
					onBack={addCameFromDetails ? handleBackFromAdd : undefined}
					open={true}
					onOpenChange={(open) => {
						if (!open) {
							setAddMovieDate(null);
							setAddCameFromDetails(false);
						}
					}}
				/>
			)}

			{/* Desktop: Day Details Dialog */}
			<MovieCalendarDayDetailsDialog
				dateKey={
					detailsDate
						? getEventDateKey(
								detailsDate.year,
								detailsDate.month,
								detailsDate.day,
							)
						: null
				}
				events={detailsEvents}
				onAddMovie={
					detailsEvents.length > 0
						? handleAddMovieFromDetails
						: undefined
				}
				open={detailsDate !== null}
				onOpenChange={(open) => {
					if (!open) {
						setDetailsDate(null);
					}
				}}
			/>
		</div>
	);
}
