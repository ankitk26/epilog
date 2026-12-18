import { Image } from "@unpic/react";
import { useState } from "react";
import { Button } from "@/components/button";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import type { CalendarMovieEvent } from "@/types/calendar-movie-event";
import MovieCalendarAddEventDialog from "./movie-calendar-add-event-dialog";
import MovieCalendarEventDetailsDialog from "./movie-calendar-event-details-dialog";

type Props = {
	selectedDate: { day: number; month: number; year: number } | null;
	events: CalendarMovieEvent[];
};

const weekDays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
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

export default function MovieCalendarMobileDayEventsList({
	selectedDate,
	events,
}: Props) {
	const [selectedEvent, setSelectedEvent] =
		useState<CalendarMovieEvent | null>(null);

	useDialogHistory(
		selectedEvent !== null,
		() => setSelectedEvent(null),
		"mobile-calendar-event",
	);

	if (!selectedDate) {
		return null;
	}

	const dateObj = new Date(
		selectedDate.year,
		selectedDate.month,
		selectedDate.day,
	);
	const dayOfWeek = weekDays[dateObj.getDay()];

	return (
		<>
			<div className="sm:hidden">
				<div className="mb-4 flex items-center justify-between px-2">
					<div className="flex items-center gap-2">
						<span className="text-3xl font-semibold text-foreground">
							{selectedDate.day}
						</span>
						<span className="text-lg text-muted-foreground">
							{dayOfWeek}
						</span>
					</div>
					{events.length > 0 && (
						<MovieCalendarAddEventDialog
							day={selectedDate.day}
							month={selectedDate.month}
							year={selectedDate.year}
						>
							<Button
								aria-label="Add movie"
								size="sm"
								variant="outline"
							>
								Add movie
							</Button>
						</MovieCalendarAddEventDialog>
					)}
				</div>

				<div className="flex flex-col gap-2">
					{events.length === 0 ? (
						<>
							<div className="px-2 py-2 text-center text-sm text-muted-foreground">
								No events on {months[selectedDate.month]}{" "}
								{selectedDate.day}
							</div>
							<MovieCalendarAddEventDialog
								day={selectedDate.day}
								month={selectedDate.month}
								year={selectedDate.year}
							>
								<button
									className="mx-auto rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground fine-hover:hover:bg-secondary"
									type="button"
								>
									Add movie
								</button>
							</MovieCalendarAddEventDialog>
						</>
					) : (
						events.map((event) => (
							<button
								className="flex items-center gap-3 rounded-lg bg-card px-3 py-3 text-left fine-hover:hover:bg-secondary"
								key={event.movieEventId}
								onClick={() => setSelectedEvent(event)}
								type="button"
							>
								<div className="aspect-2/3 w-10 shrink-0 overflow-hidden rounded-md bg-secondary">
									{event.image ? (
										<Image
											alt={event.name}
											className="h-full w-full object-cover"
											height={90}
											src={event.image}
											width={60}
										/>
									) : (
										<div className="flex h-full w-full items-center justify-center">
											<span className="text-xs text-muted-foreground/50">
												{event.name
													.charAt(0)
													.toUpperCase()}
											</span>
										</div>
									)}
								</div>

								<div className="min-w-0 flex-1">
									<h4 className="truncate text-base font-medium text-foreground">
										{event.name}
									</h4>
								</div>
							</button>
						))
					)}
				</div>
			</div>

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
}
