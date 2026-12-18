import { convexQuery } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { useQuery } from "@tanstack/react-query";
import type { FunctionReturnType } from "convex/server";
import CalendarDayCell from "@/components/calendar-day-cell";
import CalendarMonthView from "@/components/calendar-month-view";
import { calendarMonthNames, calendarMonths } from "@/hooks/use-month-carousel";
import type { CalendarMovieEvent } from "@/types/calendar-movie-event";
import MovieCalendarAddEventDialog from "./movie-calendar-add-event-dialog";
import MovieCalendarDayDetailsDialog from "./movie-calendar-day-details-dialog";
import MovieCalendarMobileDayEventsList from "./movie-calendar-mobile-day-events-list";

export default function MovieCalendarMonthGrid() {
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

	return (
		<CalendarMonthView
			addHistoryId="calendar-add-event"
			detailsHistoryId="calendar-day-details"
			entriesByDate={movieCalendarEventsByDate}
			gridLabel={(month, year) =>
				`${calendarMonths[month]} ${year} calendar`
			}
			renderAddDialog={({ date, onBack, onClose }) => (
				<MovieCalendarAddEventDialog
					day={date.day}
					month={date.month}
					year={date.year}
					onBack={onBack}
					onOpenChange={(open) => {
						if (!open) {
							onClose();
						}
					}}
					open={true}
				/>
			)}
			renderCell={({ cell, entries, isSelected, onActivate }) => (
				<CalendarDayCell
					ariaLabel={
						`${calendarMonthNames[cell.month]} ${cell.day}, ${cell.year}` +
						(entries.length > 0
							? `, ${entries.length} ${
									entries.length === 1 ? "event" : "events"
								}`
							: "")
					}
					col={cell.col}
					dateKey={cell.dateKey}
					entries={entries}
					entryId={(event) => event.movieEventId}
					isCurrentMonth={cell.isCurrentMonth}
					isSelected={isSelected}
					key={cell.dateKey}
					label={cell.day}
					month={cell.month}
					onActivate={onActivate}
					row={cell.row}
					year={cell.year}
				/>
			)}
			renderDayList={({ selectedDate, entries }) => (
				<MovieCalendarMobileDayEventsList
					selectedDate={selectedDate}
					events={entries}
				/>
			)}
			renderDetailsDialog={({ dateKey, entries, onAdd, onClose }) => (
				<MovieCalendarDayDetailsDialog
					dateKey={dateKey}
					events={entries}
					onAddMovie={onAdd}
					onOpenChange={(open) => {
						if (!open) {
							onClose();
						}
					}}
					open={true}
				/>
			)}
		/>
	);
}
