import { useState } from "react";
import { CalendarGridDay } from "@/components/calendar-grid-parts";
import { DayPill, DayPills } from "@/components/day-pills-parts";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { cn } from "@/lib/utils";
import type { CalendarMovieEvent } from "@/types/calendar-movie-event";
import MovieCalendarEventDetailsDialog from "./movie-calendar-event-details-dialog";

const months = [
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

type Props = {
	col: number;
	dateKey: string;
	events?: CalendarMovieEvent[];
	isCurrentMonth?: boolean;
	isSelected?: boolean;
	label: number;
	month: number;
	onActivate: (dateKey: string) => void;
	row: number;
	year: number;
};

export default function MovieCalendarDayCell({
	col,
	dateKey,
	events = [],
	isCurrentMonth = false,
	isSelected = false,
	label,
	month,
	onActivate,
	row,
	year,
}: Props) {
	const [selectedEvent, setSelectedEvent] =
		useState<CalendarMovieEvent | null>(null);

	useDialogHistory(
		!!selectedEvent,
		() => setSelectedEvent(null),
		"calendar-event",
	);

	const today = new Date();

	const currentMonth = today.getMonth();
	const currentDay = today.getDate();
	const currentYear = today.getFullYear();

	const isDayToday =
		currentDay === label && currentMonth === month && currentYear === year;
	const isCurrentDayCell = isDayToday && isCurrentMonth;

	const ariaLabel =
		`${months[month]} ${label}, ${year}` +
		(events.length > 0
			? `, ${events.length} ${events.length === 1 ? "event" : "events"}`
			: "");

	return (
		<>
			<CalendarGridDay
				aria-label={ariaLabel}
				className={cn(
					"col-span-1 flex min-h-14 w-full cursor-pointer flex-col gap-1 rounded-xl bg-card/70 p-1 text-left text-xs focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none focus-visible:ring-inset sm:min-h-20 sm:gap-2 sm:p-2 sm:text-xs lg:min-h-24 lg:p-3 fine-hover:hover:border-border",
					isCurrentMonth ? "" : "text-muted-foreground",
					isCurrentDayCell
						? "bg-primary/10 font-medium text-foreground ring-1 ring-primary/60"
						: "",
					isSelected && !isCurrentDayCell
						? "ring-2 ring-primary ring-inset"
						: "",
				)}
				col={col}
				dateKey={dateKey}
				onClick={() => onActivate(dateKey)}
				row={row}
			>
				<div className="flex items-center justify-between gap-1 sm:gap-2">
					<span>{label}</span>
				</div>

				{/* Mobile: Show colored bars only */}
				<div className="flex flex-col gap-1 sm:hidden">
					{events.slice(0, 3).map((_, index) => (
						<div
							key={index}
							className={cn(
								"h-1.5 w-full rounded-full",
								isCurrentDayCell ? "bg-primary" : "bg-primary",
							)}
						/>
					))}
					{events.length > 3 && (
						<div className="text-center text-xs text-muted-foreground">
							+{events.length - 3}
						</div>
					)}
				</div>

				{/* Desktop/Tablet: Show event name pills */}
				<DayPills
					aria-label={`Events on ${months[month]} ${label}`}
					className="hidden flex-col gap-1 sm:flex sm:gap-1"
				>
					{events.map((event) => (
						<DayPill
							className={cn(
								"truncate rounded-full bg-primary px-1 py-1 text-left text-xs leading-tight text-primary-foreground sm:px-2 sm:py-1 sm:text-xs fine-hover:hover:border-border",
							)}
							key={event.movieEventId}
							onClick={(e) => handleEventChipClick(e, event)}
							pillKey={event.movieEventId}
						>
							{event.name}
						</DayPill>
					))}
				</DayPills>
			</CalendarGridDay>
			<MovieCalendarEventDetailsDialog
				event={selectedEvent}
				open={selectedEvent !== null}
				onOpenChange={(open) => {
					if (!open) {
						setSelectedEvent(null);
					}
				}}
			/>
		</>
	);

	function handleEventChipClick(
		e: React.MouseEvent,
		event: CalendarMovieEvent,
	) {
		e.stopPropagation();
		setSelectedEvent(event);
	}
}
