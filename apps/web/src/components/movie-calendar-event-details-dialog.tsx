import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { SpinnerIcon, XIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { DateInput } from "@ui-sdk/react/date-input";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { toast } from "@ui-sdk/react/toast";
import { Image } from "@unpic/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/button";
import { useFullSheet } from "@/hooks/use-full-sheet";
import { cn } from "@/lib/utils";
import type { MediaType } from "@/types";
import type { CalendarMovieEvent } from "@/types/calendar-movie-event";
import MediaTypeIcon from "./media-type-icon";

type Props = {
	event: CalendarMovieEvent | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

function formatMediaType(type: MediaType) {
	switch (type) {
		case "tv":
			return "TV";
		default:
			return type.charAt(0).toUpperCase() + type.slice(1);
	}
}

function formatDate(isoDate: string) {
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(new Date(`${isoDate}T00:00:00`));
}

function eventPhrase(type: MediaType, date: string): string {
	const verb = type === "book" || type === "manga" ? "Read" : "Watched";
	return `${verb} on ${date}`;
}

// "20261203" -> "2026-12-03", the ISO shape DateInput speaks.
const isoEventDate = (eventDate: string) =>
	`${eventDate.slice(0, 4)}-${eventDate.slice(4, 6)}-${eventDate.slice(6, 8)}`;

// A dialog that fills the screen on mobile and floats as a centered
// modal on sm:. Full height on mobile matches the media-log dialog; the
// bottom border returns on sm: so the centered panel keeps a uniform
// border.
const dialogContentClass =
	"top-auto right-0 bottom-0 left-0 m-0 flex h-auto max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col rounded-b-none border-0 bg-background pt-3 sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:border-border";

export default function MovieCalendarEventDetailsDialog({
	event,
	open,
	onOpenChange,
}: Props) {
	const [date, setDate] = useState<string | null>(null);
	const { isFull, ref: sheetRef } = useFullSheet(open);
	const contentRef = useRef<HTMLDivElement>(null);

	const eventDate = useMemo(
		() => (event ? isoEventDate(event.eventDate) : null),
		[event],
	);

	useEffect(() => {
		if (open) {
			setDate(eventDate);
		}
	}, [open, eventDate]);

	const updateEventDateMutation = useMutation({
		mutationFn: useConvexMutation(api.movieEvents.updateEventDate),
		onSuccess: (response) => {
			if (response === "Already added") {
				toast.error("Movie already added for that day");
				return;
			}

			toast.success("Event date updated");
			onOpenChange(false);
		},
		onError: () => {
			toast.error("Something went wrong!");
		},
	});

	const deleteEventMutation = useMutation({
		mutationFn: useConvexMutation(api.movieEvents.remove),
		onSuccess: () => {
			toast.success("Event removed");
			onOpenChange(false);
		},
		onError: () => {
			toast.error("Something went wrong!");
		},
	});

	if (!event) {
		return null;
	}

	const mediaType = event.type;
	const isLoading =
		updateEventDateMutation.isPending || deleteEventMutation.isPending;
	const formattedEventDate = eventDate
		? eventPhrase(mediaType, formatDate(eventDate))
		: "";
	const hasDateChanged = date !== null && date !== eventDate;

	const updateDate = () => {
		if (isLoading || !hasDateChanged || !date) {
			return;
		}

		updateEventDateMutation.mutate({
			movieEventId: event.movieEventId,
			eventDate: date.replaceAll("-", ""),
		});
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogBackdrop className="bg-black/40 backdrop-blur-sm" />
			<DialogContent
				ref={(element) => {
					sheetRef.current = element;
					contentRef.current = element;
				}}
				className={cn(
					dialogContentClass,
					"gap-6 p-6",
					isFull ? "rounded-none" : "rounded-t-2xl",
				)}
				initialFocus={() =>
					contentRef.current?.querySelector(
						'input[data-slot="date-input-segment"]',
					)
				}
				style={{
					paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
				}}
			>
				<form
					className="contents"
					onSubmit={(formEvent) => {
						formEvent.preventDefault();
						updateDate();
					}}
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

					<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
						<DialogTitle className="text-xl leading-tight font-normal tracking-tight text-foreground">
							{event.name || "Untitled"}
						</DialogTitle>

						<div className="flex gap-4">
							<div className="aspect-[2/3] w-24 flex-shrink-0 overflow-hidden rounded-lg bg-secondary sm:w-20">
								{event.image ? (
									<Image
										alt={event.name || "Media poster"}
										className="h-full w-full object-cover"
										height={144}
										src={event.image}
										width={96}
									/>
								) : (
									<div className="flex h-full w-full items-center justify-center">
										<MediaTypeIcon
											className="size-5 text-muted-foreground/50"
											type={mediaType}
										/>
									</div>
								)}
							</div>

							<div className="min-w-0 flex-1 space-y-2 pt-1">
								<p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
									{formatMediaType(mediaType)}
									{event.releaseYear ? (
										<span className="rounded-md bg-secondary/60 px-1 text-xs text-muted-foreground tabular-nums">
											{event.releaseYear}
										</span>
									) : null}
								</p>

								<p className="pt-1 text-xs text-muted-foreground/70">
									{formattedEventDate}
								</p>
							</div>
						</div>

						<Field>
							<FieldLabel className="section-label">
								Date watched
							</FieldLabel>
							<DateInput
								className="w-full text-sm"
								locale="en-GB"
								value={date}
								onValueChange={setDate}
							/>
						</Field>
					</div>

					<div className="flex shrink-0 flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
						<Button
							disabled={isLoading}
							onClick={() =>
								deleteEventMutation.mutate({
									movieEventId: event.movieEventId,
								})
							}
							type="button"
							variant="destructive"
						>
							{deleteEventMutation.isPending ? (
								<SpinnerIcon className="size-4 animate-spin" />
							) : (
								"Delete event"
							)}
						</Button>

						<div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
							<Button
								disabled={isLoading}
								onClick={() => onOpenChange(false)}
								type="button"
								variant="outline"
							>
								Cancel
							</Button>
							<Button
								disabled={isLoading || !hasDateChanged}
								type="submit"
							>
								{updateEventDateMutation.isPending ? (
									<SpinnerIcon className="size-4 animate-spin" />
								) : (
									"Update date"
								)}
							</Button>
						</div>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
