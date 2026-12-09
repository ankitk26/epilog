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
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { useIsMobile } from "@/hooks/use-mobile";
import { buildDemoReadingLogGroups } from "@/lib/reading-log-demo";
import type { ReadingLogEntry } from "@/types/reading-log-entry";
import BookLogAddSessionDialog from "./book-log-add-session-dialog";
import BookLogDayCell from "./book-log-day-cell";
import BookLogDayDetailsDialog from "./book-log-day-details-dialog";
import BookLogMobileDayList from "./book-log-mobile-day-list";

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

export default function BookLogMonthGrid() {
	const today = new Date();
	const currentMonth = today.getMonth();
	const currentYear = today.getFullYear();
	const isMobile = useIsMobile();

	const [selectedMonth, setSelectedMonth] = useState(currentMonth);
	const [selectedYear, setSelectedYear] = useState(currentYear);
	const [selectedDate, setSelectedDate] = useState<{
		day: number;
		month: number;
		year: number;
	}>({
		day: today.getDate(),
		month: currentMonth,
		year: currentYear,
	});
	const [detailsDate, setDetailsDate] = useState<{
		day: number;
		month: number;
		year: number;
	} | null>(null);
	const [addDate, setAddDate] = useState<{
		day: number;
		month: number;
		year: number;
	} | null>(null);
	const [addCameFromDetails, setAddCameFromDetails] = useState(false);
	// The date a month jump should focus once the new view renders.
	const [pendingFocusDate, setPendingFocusDate] = useState<string | null>(
		null,
	);

	useDialogHistory(
		!!detailsDate,
		() => setDetailsDate(null),
		"book-log-day-details",
	);
	useDialogHistory(!!addDate, () => setAddDate(null), "book-log-add-session");
	const { data: readingLogGroups = [] } = useQuery(
		convexQuery(api.readingLogs.getAll),
	);
	const { data: logs = [] } = useQuery(convexQuery(api.logs.all));

	// Demo-only preview: with no real history yet, dev builds render
	// November from the library's finished/reading books so the view can
	// be tried without seeding.
	// SAFETY: logs is already the api.logs.all payload shape, exactly what
	// the demo builder consumes.
	const demoGroups =
		import.meta.env.DEV && readingLogGroups.length === 0
			? buildDemoReadingLogGroups(
					logs as FunctionReturnType<typeof api.logs.all>,
				)
			: [];
	const sourceGroups =
		readingLogGroups.length > 0 ? readingLogGroups : demoGroups;

	const sessionsByDate = new Map<string, ReadingLogEntry[]>();

	// SAFETY: the Convex query and the demo builder share the getAll
	// day-group shape.
	for (const dayGroup of sourceGroups as FunctionReturnType<
		typeof api.readingLogs.getAll
	>) {
		const [eventDate, entries] = Object.entries(dayGroup)[0] ?? [];

		if (!eventDate || !entries) {
			continue;
		}

		// SAFETY: the generated day payload stores each date value as
		// reading log entries.
		sessionsByDate.set(eventDate, entries as ReadingLogEntry[]);
	}

	// Month summary: everything logged inside the displayed month only.
	const monthPrefix = `${selectedYear.toString().padStart(4, "0")}${(
		selectedMonth + 1
	)
		.toString()
		.padStart(2, "0")}`;
	const monthBooks = new Set<string>();

	for (const [dateKey, entries] of sessionsByDate) {
		if (!dateKey.startsWith(monthPrefix)) {
			continue;
		}

		for (const entry of entries) {
			monthBooks.add(entry.name);
		}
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

		setSelectedMonth(nextMonth);
		setSelectedYear(nextYear);
		setSelectedDate(selectDefaultDate(nextMonth, nextYear));
	};

	const goToNextMonth = () => {
		const nextMonth = selectedMonth === 11 ? 0 : selectedMonth + 1;
		const nextYear = selectedMonth === 11 ? selectedYear + 1 : selectedYear;

		setSelectedMonth(nextMonth);
		setSelectedYear(nextYear);
		setSelectedDate(selectDefaultDate(nextMonth, nextYear));
	};

	const goToCurrentMonth = () => {
		setSelectedMonth(currentMonth);
		setSelectedYear(currentYear);
		setSelectedDate(selectDefaultDate(currentMonth, currentYear));
	};

	const getSessionDateKey = (year: number, month: number, day: number) =>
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
		return getSessionDateKey(
			date.getFullYear(),
			date.getMonth(),
			date.getDate(),
		);
	};

	// A grid cell for every square of the month view: leading and trailing
	// days of the neighbouring months fill the edges.
	const cells: Array<{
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
			dateKey: getSessionDateKey(year, month, day),
			day,
			isCurrentMonth: false,
			month,
			year,
		});
	}

	for (let day = 1; day <= totalDaysInCurrentMonth; day++) {
		cells.push({
			dateKey: getSessionDateKey(selectedYear, selectedMonth, day),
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
			dateKey: getSessionDateKey(year, month, day),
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
	const todayKey = getSessionDateKey(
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

		setSelectedMonth(targetDate.getMonth());
		setSelectedYear(targetDate.getFullYear());
		setSelectedDate(
			selectDefaultDate(targetDate.getMonth(), targetDate.getFullYear()),
		);
		setPendingFocusDate(targetKey);
	};

	const handleDayActivate = (dateKey: string) => {
		const cell = cells.find((candidate) => candidate.dateKey === dateKey);
		if (!cell) return;

		// On mobile: select the day to show its sessions below. On desktop:
		// open the day's details, or the backfill flow when nothing was
		// logged yet.
		if (isMobile) {
			handleSelectDate(cell.day, cell.month, cell.year);
		} else if ((sessionsByDate.get(dateKey) ?? []).length === 0) {
			setAddDate({
				day: cell.day,
				month: cell.month,
				year: cell.year,
			});
			setAddCameFromDetails(false);
		} else {
			setDetailsDate({
				day: cell.day,
				month: cell.month,
				year: cell.year,
			});
		}
	};

	const handleSelectDate = (day: number, month: number, year: number) => {
		setSelectedDate({ day, month, year });
	};

	const isDateSelected = (day: number, month: number, year: number) => {
		return (
			selectedDate.day === day &&
			selectedDate.month === month &&
			selectedDate.year === year
		);
	};

	const getSelectedDateEntries = (): ReadingLogEntry[] => {
		return (
			sessionsByDate.get(
				getSessionDateKey(
					selectedDate.year,
					selectedDate.month,
					selectedDate.day,
				),
			) ?? []
		);
	};

	const handleAddBookFromDetails = () => {
		if (!detailsDate) {
			return;
		}

		setAddDate(detailsDate);
		setAddCameFromDetails(true);
		setDetailsDate(null);
	};

	const handleBackFromAdd = () => {
		if (!addDate) {
			return;
		}

		setAddDate(null);

		// Arriving from a day's details returns there.
		if (addCameFromDetails) {
			setDetailsDate(addDate);
			setAddCameFromDetails(false);
		}
	};

	const detailsEntries = detailsDate
		? (sessionsByDate.get(
				getSessionDateKey(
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

				<h1 className="order-first px-0 text-2xl font-light tracking-tight text-foreground sm:order-none">
					{months[selectedMonth]} {selectedYear}
				</h1>
			</div>

			{monthBooks.size > 0 && (
				<p className="flex flex-wrap items-center gap-2 px-1 text-sm text-muted-foreground">
					{monthBooks.size} {monthBooks.size === 1 ? "book" : "books"}{" "}
					read
				</p>
			)}

			<div className="h-full rounded-xl bg-card/40 p-2 sm:p-3">
				<CalendarGrid
					aria-label={`${months[selectedMonth]} ${selectedYear} reading log`}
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
								className="col-span-1 mb-2 text-center text-xs font-medium tracking-wide text-muted-foreground uppercase sm:mb-3"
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
								<BookLogDayCell
									col={cell.col}
									dateKey={cell.dateKey}
									entries={
										sessionsByDate.get(cell.dateKey) ?? []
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

			{/* Mobile day sessions list - shows below the grid on small screens */}
			<BookLogMobileDayList
				onAdd={() => {
					if (!selectedDate) {
						return;
					}

					setAddDate({
						day: selectedDate.day,
						month: selectedDate.month,
						year: selectedDate.year,
					});
					setAddCameFromDetails(false);
				}}
				onAddFromDetails={() => {
					if (!selectedDate) {
						return;
					}

					setAddDate({
						day: selectedDate.day,
						month: selectedDate.month,
						year: selectedDate.year,
					});
					setAddCameFromDetails(true);
				}}
				selectedDate={selectedDate}
				entries={getSelectedDateEntries()}
			/>

			<BookLogAddSessionDialog
				dateKey={
					addDate
						? getSessionDateKey(
								addDate.year,
								addDate.month,
								addDate.day,
							)
						: null
				}
				onBack={addCameFromDetails ? handleBackFromAdd : undefined}
				open={addDate !== null}
				onOpenChange={(open) => {
					if (!open) {
						setAddDate(null);
						setAddCameFromDetails(false);
					}
				}}
			/>

			<BookLogDayDetailsDialog
				dateKey={
					detailsDate
						? getSessionDateKey(
								detailsDate.year,
								detailsDate.month,
								detailsDate.day,
							)
						: null
				}
				entries={detailsEntries}
				onAddBook={
					detailsEntries.length > 0
						? handleAddBookFromDetails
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
