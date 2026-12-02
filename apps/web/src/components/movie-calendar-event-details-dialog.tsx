import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { SpinnerIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { DialogTitle } from "@ui-sdk/react/dialog";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectGroupLabel,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@ui-sdk/react/select";
import { toast } from "@ui-sdk/react/toast";
import { Image } from "@unpic/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	BottomSheetDialogContent,
	Dialog,
} from "@/components/bottom-sheet-dialog";
import { Button } from "@/components/button";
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

function parseEventDate(eventDate: string) {
	const year = Number(eventDate.slice(0, 4));
	const month = Number(eventDate.slice(4, 6)) - 1;
	const day = Number(eventDate.slice(6, 8));
	return new Date(year, month, day);
}

function formatDate(date: Date) {
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(date);
}

function eventPhrase(type: MediaType, date: string): string {
	const verb = type === "book" || type === "manga" ? "Read" : "Watched";
	return `${verb} on ${date}`;
}

function getDaysInMonth(year: number, month: number) {
	return new Date(year, month, 0).getDate();
}

const selectTriggerClass =
	"flex h-8 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";
const selectContentClass =
	"z-50 max-h-[var(--available-height)] min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg";
const selectItemClass =
	"relative flex min-h-7 w-full cursor-default items-center rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground";
const selectGroupLabelClass =
	"px-2 py-1.5 text-xs font-medium text-muted-foreground";

const months = [
	{ value: null, label: "Month" },
	{ value: "1", label: "Jan" },
	{ value: "2", label: "Feb" },
	{ value: "3", label: "Mar" },
	{ value: "4", label: "Apr" },
	{ value: "5", label: "May" },
	{ value: "6", label: "Jun" },
	{ value: "7", label: "Jul" },
	{ value: "8", label: "Aug" },
	{ value: "9", label: "Sep" },
	{ value: "10", label: "Oct" },
	{ value: "11", label: "Nov" },
	{ value: "12", label: "Dec" },
];

const monthOptions = months.filter(
	(month): month is { value: string; label: string } => month.value !== null,
);

export default function MovieCalendarEventDetailsDialog({
	event,
	open,
	onOpenChange,
}: Props) {
	const [selectedDay, setSelectedDay] = useState<string>("");
	const [selectedMonth, setSelectedMonth] = useState<string>("");
	const [selectedYear, setSelectedYear] = useState<string>("");
	const titleRef = useRef<HTMLHeadingElement>(null);

	const eventDate = useMemo(
		() => (event ? parseEventDate(event.eventDate) : undefined),
		[event],
	);

	useEffect(() => {
		if (!event) {
			setSelectedDay("");
			setSelectedMonth("");
			setSelectedYear("");
			return;
		}

		const parsedDate = parseEventDate(event.eventDate);
		setSelectedDay(parsedDate.getDate().toString());
		setSelectedMonth((parsedDate.getMonth() + 1).toString());
		setSelectedYear(parsedDate.getFullYear().toString());
	}, [event]);

	const currentYear = new Date().getFullYear();
	const yearOptions = Array.from(
		{ length: currentYear - 2000 + 1 },
		(_, index) => ({
			value: (currentYear - index).toString(),
			label: (currentYear - index).toString(),
		}),
	);
	const selectedMonthNumber = Number(selectedMonth || "1");
	const selectedYearNumber = Number(selectedYear || currentYear);
	const dayOptions = Array.from(
		{
			length: getDaysInMonth(selectedYearNumber, selectedMonthNumber),
		},
		(_, index) => {
			const day = (index + 1).toString();
			return {
				value: day,
				label: day.padStart(2, "0"),
			};
		},
	);

	const updateEventDateMutation = useMutation({
		mutationFn: useConvexMutation(api.movieEvents.updateEventDate),
		onSuccess: (response: string) => {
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

	const hasDateChanged =
		!!selectedDay &&
		!!selectedMonth &&
		!!selectedYear &&
		`${selectedYear}${selectedMonth.padStart(2, "0")}${selectedDay.padStart(2, "0")}` !==
			event.eventDate;

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				onOpenChange(nextOpen);
				if (nextOpen) {
					const parsedDate = parseEventDate(event.eventDate);
					setSelectedDay(parsedDate.getDate().toString());
					setSelectedMonth((parsedDate.getMonth() + 1).toString());
					setSelectedYear(parsedDate.getFullYear().toString());
				}
			}}
		>
			<BottomSheetDialogContent
				className="p-6 sm:p-6"
				initialFocus={() => titleRef.current}
				showCloseButton
			>
				<div className="relative z-10 flex-shrink-0">
					<DialogTitle
						ref={titleRef}
						className="text-xl leading-tight font-normal tracking-tight text-foreground"
						tabIndex={-1}
					>
						{event.name || "Untitled"}
					</DialogTitle>
				</div>

				<div className="relative z-10 flex flex-col gap-6 overflow-y-auto">
					{/* Media summary */}
					<div className="flex gap-4">
						<div className="aspect-[2/3] w-24 flex-shrink-0 overflow-hidden rounded-lg bg-secondary shadow-sm sm:w-20">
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

					{/* Date watched field */}
					<div className="space-y-3">
						<label className="section-label block">
							Date watched
						</label>
						<div className="grid grid-cols-3 gap-2">
							<Select
								aria-label="Day"
								items={dayOptions.map((day) => day.value)}
								placeholder="Day"
								value={selectedDay}
								onValueChange={(value) =>
									setSelectedDay(value ?? "")
								}
							>
								<SelectTrigger className={selectTriggerClass}>
									<SelectValue />
								</SelectTrigger>
								<SelectContent className={selectContentClass}>
									<SelectGroup>
										<SelectGroupLabel
											className={selectGroupLabelClass}
										>
											Day
										</SelectGroupLabel>
										{dayOptions.map((day) => (
											<SelectItem
												className={selectItemClass}
												key={day.value}
												value={day.value}
											>
												{day.label}
											</SelectItem>
										))}
									</SelectGroup>
								</SelectContent>
							</Select>
							<Select
								aria-label="Month"
								items={monthOptions.map((month) => month.value)}
								placeholder="Month"
								value={selectedMonth}
								onValueChange={(value) => {
									setSelectedMonth(value ?? "");
									const daysInTargetMonth = getDaysInMonth(
										selectedYearNumber,
										Number(value ?? "1"),
									);

									if (
										Number(selectedDay) > daysInTargetMonth
									) {
										setSelectedDay(
											daysInTargetMonth.toString(),
										);
									}
								}}
							>
								<SelectTrigger className={selectTriggerClass}>
									<SelectValue />
								</SelectTrigger>
								<SelectContent className={selectContentClass}>
									<SelectGroup>
										<SelectGroupLabel
											className={selectGroupLabelClass}
										>
											Month
										</SelectGroupLabel>
										{monthOptions.map((monthOption) => (
											<SelectItem
												className={selectItemClass}
												key={monthOption.value}
												value={monthOption.value}
											>
												{monthOption.label}
											</SelectItem>
										))}
									</SelectGroup>
								</SelectContent>
							</Select>
							<Select
								aria-label="Year"
								items={yearOptions.map((year) => year.value)}
								placeholder="Year"
								value={selectedYear}
								onValueChange={(value) => {
									setSelectedYear(value ?? "");
									const daysInTargetMonth = getDaysInMonth(
										Number(value ?? currentYear.toString()),
										selectedMonthNumber,
									);

									if (
										Number(selectedDay) > daysInTargetMonth
									) {
										setSelectedDay(
											daysInTargetMonth.toString(),
										);
									}
								}}
							>
								<SelectTrigger className={selectTriggerClass}>
									<SelectValue />
								</SelectTrigger>
								<SelectContent className={selectContentClass}>
									<SelectGroup>
										<SelectGroupLabel
											className={selectGroupLabelClass}
										>
											Year
										</SelectGroupLabel>
										{yearOptions.map((yearOption) => (
											<SelectItem
												className={selectItemClass}
												key={yearOption.value}
												value={yearOption.value}
											>
												{yearOption.label}
											</SelectItem>
										))}
									</SelectGroup>
								</SelectContent>
							</Select>
						</div>
					</div>

					{/* Footer actions */}
					<div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
						<Button
							disabled={isLoading}
							onClick={() =>
								deleteEventMutation.mutate({
									movieEventId: event.movieEventId,
								})
							}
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
								variant="outline"
							>
								Cancel
							</Button>
							<Button
								disabled={isLoading || !hasDateChanged}
								onClick={() => {
									if (
										!selectedDay ||
										!selectedMonth ||
										!selectedYear
									) {
										return;
									}

									updateEventDateMutation.mutate({
										movieEventId: event.movieEventId,
										eventDate: `${selectedYear}${selectedMonth.padStart(2, "0")}${selectedDay.padStart(2, "0")}`,
									});
								}}
							>
								{updateEventDateMutation.isPending ? (
									<SpinnerIcon className="size-4 animate-spin" />
								) : (
									"Update date"
								)}
							</Button>
						</div>
					</div>
				</div>
			</BottomSheetDialogContent>
		</Dialog>
	);
}
