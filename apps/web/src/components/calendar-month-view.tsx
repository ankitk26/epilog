import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import {
	CalendarGrid,
	CalendarGridRow,
} from "@/components/calendar-grid-parts";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { useIsMobile } from "@/hooks/use-mobile";
import {
	buildMonthWeeks,
	calendarMonths,
	calendarWeekDays,
	monthDateKey,
	type MonthCell,
	type SelectedDate,
	useMonthCarousel,
} from "@/hooks/use-month-carousel";

type CalendarMonthViewProps<T> = {
	entriesByDate: Map<string, T[]>;
	gridLabel: (month: number, year: number) => string;
	detailsHistoryId: string;
	addHistoryId: string;
	renderSummary?: (view: { month: number; year: number }) => ReactNode;
	renderCell: (args: {
		cell: MonthCell & { col: number; row: number };
		entries: T[];
		isSelected: boolean;
		onActivate: (dateKey: string) => void;
	}) => ReactNode;
	renderDayList: (args: {
		selectedDate: SelectedDate;
		entries: T[];
		openAdd: () => void;
	}) => ReactNode;
	renderAddDialog: (args: {
		date: SelectedDate;
		onBack?: () => void;
		onClose: () => void;
	}) => ReactNode;
	renderDetailsDialog: (args: {
		date: SelectedDate;
		dateKey: string;
		entries: T[];
		onAdd?: () => void;
		onClose: () => void;
	}) => ReactNode;
};

export default function CalendarMonthView<T>({
	entriesByDate,
	gridLabel,
	detailsHistoryId,
	addHistoryId,
	renderSummary,
	renderCell,
	renderDayList,
	renderAddDialog,
	renderDetailsDialog,
}: CalendarMonthViewProps<T>) {
	const isMobile = useIsMobile();
	const {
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
		goToPreviousMonth,
		goToNextMonth,
		goToCurrentMonth,
		handleSwipeMove,
		handleSwipeEnd,
		handleLeaveMonth,
		todayKey,
	} = useMonthCarousel();

	const [addDate, setAddDate] = useState<SelectedDate | null>(null);
	const [detailsDate, setDetailsDate] = useState<SelectedDate | null>(null);
	const [addCameFromDetails, setAddCameFromDetails] = useState(false);

	const handleAddFromDetails = () => {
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

		if (addCameFromDetails) {
			setDetailsDate(addDate);
			setAddCameFromDetails(false);
		}
	};

	const closeAdd = () => {
		setAddDate(null);
		setAddCameFromDetails(false);
	};

	useDialogHistory(
		!!detailsDate,
		() => setDetailsDate(null),
		detailsHistoryId,
	);
	useDialogHistory(!!addDate, handleBackFromAdd, addHistoryId);

	const handleDayActivate = (dateKey: string) => {
		const cell = buildMonthWeeks(view.month, view.year)
			.flat()
			.find((candidate) => candidate.dateKey === dateKey);
		if (!cell) {
			return;
		}

		if (isMobile) {
			setSelectedDate({
				day: cell.day,
				month: cell.month,
				year: cell.year,
			});
		} else if ((entriesByDate.get(dateKey) ?? []).length === 0) {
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

	const isDateSelected = (cell: {
		day: number;
		month: number;
		year: number;
	}) =>
		selectedDate.day === cell.day &&
		selectedDate.month === cell.month &&
		selectedDate.year === cell.year;

	const detailsDateKey = detailsDate
		? monthDateKey(detailsDate.year, detailsDate.month, detailsDate.day)
		: null;
	const detailsEntries = detailsDate
		? (entriesByDate.get(detailsDateKey ?? "") ?? [])
		: [];

	const openAddForSelectedDate = () => {
		setAddDate({
			day: selectedDate.day,
			month: selectedDate.month,
			year: selectedDate.year,
		});
		setAddCameFromDetails(false);
	};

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
					aria-label={gridLabel(month, year)}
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
							{week.map((cell) =>
								renderCell({
									cell,
									entries:
										entriesByDate.get(cell.dateKey) ?? [],
									isSelected: isDateSelected(cell),
									onActivate: handleDayActivate,
								}),
							)}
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
					{calendarMonths[view.month]} {view.year}
				</h1>
			</div>

			{renderSummary?.(view)}

			<div className="rounded-xl bg-card/40 p-2 sm:p-3">
				<div className="grid grid-cols-7 gap-1 sm:gap-2">
					{calendarWeekDays.map((weekDay) => (
						<span
							className="label-mono col-span-1 mb-2 text-center sm:mb-4"
							key={weekDay}
						>
							{weekDay}
						</span>
					))}
				</div>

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

			{renderDayList({
				selectedDate,
				entries:
					entriesByDate.get(
						monthDateKey(
							selectedDate.year,
							selectedDate.month,
							selectedDate.day,
						),
					) ?? [],
				openAdd: openAddForSelectedDate,
			})}

			{addDate &&
				renderAddDialog({
					date: addDate,
					onBack: addCameFromDetails ? handleBackFromAdd : undefined,
					onClose: closeAdd,
				})}

			{detailsDate &&
				renderDetailsDialog({
					date: detailsDate,
					dateKey: detailsDateKey ?? "",
					entries: detailsEntries,
					onAdd:
						detailsEntries.length > 0
							? handleAddFromDetails
							: undefined,
					onClose: () => setDetailsDate(null),
				})}
		</div>
	);
}
