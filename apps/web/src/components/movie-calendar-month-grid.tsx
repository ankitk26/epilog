import { convexQuery } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";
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
	// The date a month jump should focus once the new view renders.
	const [pendingFocusDate, setPendingFocusDate] = useState<string | null>(
		null,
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
		selectedYear < currentYear ||
		(selectedYear === currentYear && selectedMonth < currentMonth);

	const totalDaysInPreviousMonth = new Date(
		selectedYear,
		selectedMonth,
		0,
	).getDate();

	const totalDaysInCurrentMonth = new Date(
		selectedYear,
		selectedMonth + 1,
		0,
	).getDate();

	const currentMonthFirstDayWeekDay = new Date(
		selectedYear,
		selectedMonth,
		1,
	).getDay();

	const currentMonthLastDayWeekDay = new Date(
		selectedYear,
		selectedMonth + 1,
		0,
	).getDay();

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

	const goToPreviousMonth = () => {
		const nextMonth = selectedMonth === 0 ? 11 : selectedMonth - 1;
		const nextYear = selectedMonth === 0 ? selectedYear - 1 : selectedYear;

		setMonthYear(nextMonth, nextYear);
		setSelectedDate(selectDefaultDate(nextMonth, nextYear));
	};

	const goToNextMonth = () => {
		const nextMonth = selectedMonth === 11 ? 0 : selectedMonth + 1;
		const nextYear = selectedMonth === 11 ? selectedYear + 1 : selectedYear;

		setMonthYear(nextMonth, nextYear);
		setSelectedDate(selectDefaultDate(nextMonth, nextYear));
	};

	const goToCurrentMonth = () => {
		setMonthYear(currentMonth, currentYear);
		setSelectedDate(selectDefaultDate(currentMonth, currentYear));
	};

	const getEventDateKey = (year: number, month: number, day: number) =>
		`${year.toString().padStart(4, "0")}${(month + 1)
			.toString()
			.padStart(2, "0")}${day.toString().padStart(2, "0")}`;

	const shiftDateKey = (dateKey: string, days: number) => {
		const date = new Date(
			Number(dateKey.slice(0, 4)),
			Number(dateKey.slice(4, 6)) - 1,
			Number(dateKey.slice(6, 8)),
		);
		date.setDate(date.getDate() + days);
		return getEventDateKey(
			date.getFullYear(),
			date.getMonth(),
			date.getDate(),
		);
	};

	// A grid cell for every square of the month view: leading and trailing
	// days of the neighbouring months fill the edges.
	const cells: Array<{
		col: number;
		dateKey: string;
		day: number;
		isCurrentMonth: boolean;
		month: number;
		year: number;
	}> = [];

	for (let index = 0; index < currentMonthFirstDayWeekDay; index++) {
		const day =
			totalDaysInPreviousMonth + index - currentMonthFirstDayWeekDay + 1;
		const month = selectedMonth === 0 ? 11 : selectedMonth - 1;
		const year = selectedMonth === 0 ? selectedYear - 1 : selectedYear;

		cells.push({
			col: 0,
			dateKey: getEventDateKey(year, month, day),
			day,
			isCurrentMonth: false,
			month,
			year,
		});
	}

	for (let day = 1; day <= totalDaysInCurrentMonth; day++) {
		cells.push({
			col: 0,
			dateKey: getEventDateKey(selectedYear, selectedMonth, day),
			day,
			isCurrentMonth: true,
			month: selectedMonth,
			year: selectedYear,
		});
	}

	for (let day = 1; day <= 6 - currentMonthLastDayWeekDay; day++) {
		const month = selectedMonth === 11 ? 0 : selectedMonth + 1;
		const year = selectedMonth === 11 ? selectedYear + 1 : selectedYear;

		cells.push({
			col: 0,
			dateKey: getEventDateKey(year, month, day),
			day,
			isCurrentMonth: false,
			month,
			year,
		});
	}

	const weekRows: Array<Array<(typeof cells)[number] & { col: number }>> = [];
	for (let index = 0; index < cells.length; index += 7) {
		weekRows.push(
			cells.slice(index, index + 7).map((cell, col) => ({
				...cell,
				col,
			})),
		);
	}

	// Tabbing into the grid starts the navigation on today's cell.
	const todayKey = getEventDateKey(
		today.getFullYear(),
		today.getMonth(),
		today.getDate(),
	);
	let initialCell: { row: number; col: number } | null = null;
	weekRows.forEach((week, row) => {
		for (const cell of week) {
			if (cell.dateKey === todayKey) {
				initialCell = { row, col: cell.col };
			}
		}
	});

	// On load, put the keyboard on today's cell — the arrows start there.
	// The data settling remounts the grid once and drops focus, so hold it
	// until it has stuck for a beat. Any input from the person cancels it.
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
			const todayCell = document.querySelector<HTMLElement>(
				`[data-calendar-grid] [data-date="${todayKey}"]`,
			);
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
				todayCell.focus();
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

		setMonthYear(targetDate.getMonth(), targetDate.getFullYear());
		setSelectedDate(
			selectDefaultDate(targetDate.getMonth(), targetDate.getFullYear()),
		);
		setPendingFocusDate(targetKey);
	};

	const handleDayActivate = (dateKey: string) => {
		const cell = cells.find((candidate) => candidate.dateKey === dateKey);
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
					{months[selectedMonth]} {selectedYear}
				</h1>
			</div>

			<div className="h-full rounded-xl bg-card/40 p-2 sm:p-3">
				<CalendarGrid
					aria-label={`${months[selectedMonth]} ${selectedYear} calendar`}
					className="grid grid-cols-7 gap-1 sm:gap-2"
					data-calendar-grid=""
					dateAt={(cell) =>
						weekRows[cell.row]?.[cell.col]?.dateKey ?? null
					}
					initialCell={initialCell}
					key={`${selectedYear}-${selectedMonth}`}
					onDayActivate={handleDayActivate}
					onLeaveMonth={handleLeaveMonth}
					pendingFocusDate={pendingFocusDate}
					rows={weekRows.length}
				>
					<CalendarGridRow className="contents">
						{weekDays.map((weekDay) => (
							<span
								className="label-mono col-span-1 mb-2 text-center sm:mb-3"
								key={weekDay}
								role="columnheader"
							>
								{weekDay}
							</span>
						))}
					</CalendarGridRow>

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
