import { PlusIcon, XIcon } from "@phosphor-icons/react";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Image } from "@unpic/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { useFullSheet } from "@/hooks/use-full-sheet";
import { cn } from "@/lib/utils";
import type { CalendarMovieEvent } from "@/types/calendar-movie-event";
import MovieCalendarEventDetailsDialog from "./movie-calendar-event-details-dialog";

type Props = {
	dateKey: string | null;
	events: CalendarMovieEvent[];
	onAddMovie?: () => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

const formatDate = (dateKey: string) =>
	new Intl.DateTimeFormat("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
	}).format(
		new Date(
			Number(dateKey.slice(0, 4)),
			Number(dateKey.slice(4, 6)) - 1,
			Number(dateKey.slice(6, 8)),
		),
	);

function formatMediaType(type: CalendarMovieEvent["type"]) {
	switch (type) {
		case "tv":
			return "TV";
		default:
			return type.charAt(0).toUpperCase() + type.slice(1);
	}
}

// A dialog that fills the screen on mobile and floats as a centered
// modal on sm:. Full height on mobile matches the media-log dialog; the
// bottom border returns on sm: so the centered panel keeps a uniform
// border.
const dialogContentClass =
	"top-auto right-0 bottom-0 left-0 m-0 flex h-auto max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col rounded-b-none border-0 bg-background pt-3 sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:border-border";

export default function MovieCalendarDayDetailsDialog({
	dateKey,
	events,
	onAddMovie,
	open,
	onOpenChange,
}: Props) {
	// Tapping an event's poster or title swaps this dialog for its
	// details; the back arrow returns here.
	const [detailsEvent, setDetailsEvent] = useState<CalendarMovieEvent | null>(
		null,
	);
	// Long day lists stay capped until the user asks for the rest.
	const EVENT_PREVIEW_COUNT = 6;
	const [showAllEvents, setShowAllEvents] = useState(false);

	// Hardware back closes the event details and returns here, before
	// this dialog ever leaves the stack.
	useDialogHistory(
		detailsEvent !== null,
		() => setDetailsEvent(null),
		"calendar-event-details",
	);

	// One modal at a time: opening the event details closes this
	// dialog, and its back arrow reopens it.
	const dayOpen = open && detailsEvent === null;
	const { isFull, ref: sheetRef } = useFullSheet(dayOpen);

	useEffect(() => {
		if (open) {
			setShowAllEvents(false);
		}
	}, [open]);

	if (!dateKey) {
		return null;
	}

	const visibleEvents = showAllEvents
		? events
		: events.slice(0, EVENT_PREVIEW_COUNT);

	return (
		<>
			<Dialog open={dayOpen} onOpenChange={onOpenChange}>
				<DialogBackdrop className="backdrop-blur-sm" />
				<DialogContent
					ref={sheetRef}
					className={cn(
						dialogContentClass,
						"gap-6 p-6",
						"safe-bottom-floor",
						isFull ? "rounded-none" : "rounded-t-2xl",
					)}
				>
					<DialogClose
						aria-label="Close"
						className="absolute top-4 right-4 z-20"
						render={
							<Button
								className="bg-secondary"
								size="icon-sm"
								variant="ghost"
							/>
						}
					>
						<XIcon aria-hidden="true" />
					</DialogClose>

					<header className="flex flex-col gap-1 pr-10">
						<DialogTitle className="text-xl leading-tight font-normal tracking-tight text-foreground">
							{formatDate(dateKey)}
						</DialogTitle>
						<DialogDescription className="hidden text-sm text-muted-foreground sm:block">
							{events.length > 0 &&
								`${events.length} ${events.length === 1 ? "event" : "events"}`}
						</DialogDescription>
					</header>

					{events.length > 0 ? (
						<ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
							{visibleEvents.map((event) => (
								<li
									className="flex items-center gap-3 rounded-lg bg-secondary/40 p-2"
									key={event.movieEventId}
								>
									<button
										aria-label={`View ${event.name} details`}
										className="flex min-w-0 flex-1 items-center gap-3 text-left fine-hover:hover:bg-secondary/60"
										onClick={() => setDetailsEvent(event)}
										type="button"
									>
										<div className="aspect-2/3 w-11 shrink-0 overflow-hidden rounded-md bg-secondary">
											{event.image ? (
												<Image
													alt={event.name}
													className="h-full w-full object-cover"
													height={99}
													src={event.image}
													width={66}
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
											<p className="truncate text-sm font-medium text-foreground">
												{event.name}
											</p>
											<p className="truncate text-xs text-muted-foreground">
												{formatMediaType(event.type)}
											</p>
										</div>
									</button>
								</li>
							))}
						</ul>
					) : (
						<p className="py-2 text-center text-sm text-muted-foreground">
							No events logged
						</p>
					)}

					{events.length > EVENT_PREVIEW_COUNT && !showAllEvents && (
						<Button
							className="w-full"
							onClick={() => setShowAllEvents(true)}
							variant="ghost"
						>
							Show more
						</Button>
					)}

					{onAddMovie && (
						<Button
							className="w-full"
							onClick={onAddMovie}
							variant={events.length > 0 ? "outline" : "default"}
						>
							<PlusIcon aria-hidden="true" className="size-4" />
							Add movie
						</Button>
					)}
				</DialogContent>
			</Dialog>

			{/* The event's details replaces this dialog; the back arrow
			    and hardware back both return here, while closing it closes
			    the whole flow. */}
			<MovieCalendarEventDetailsDialog
				event={detailsEvent}
				onBack={() => setDetailsEvent(null)}
				open={detailsEvent !== null}
				onOpenChange={(nextOpen) => {
					if (!nextOpen) {
						setDetailsEvent(null);
						onOpenChange(false);
					}
				}}
			/>
		</>
	);
}
