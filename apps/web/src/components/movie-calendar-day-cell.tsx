import { Image } from "@unpic/react";
import { CalendarGridDay } from "@/components/calendar-grid-parts";
import { cn } from "@/lib/utils";
import type { CalendarMovieEvent } from "@/types/calendar-movie-event";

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

	// Mobile cells fit a single poster, so the day's first event represents
	// it and the rest show behind a +N chip.
	const primaryEvent = events[0];

	return (
		<CalendarGridDay
			aria-label={ariaLabel}
			className={cn(
				"col-span-1 flex min-h-14 w-full cursor-pointer flex-col gap-1 overflow-hidden rounded-xl bg-card/70 p-1 text-left text-xs focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none focus-visible:ring-inset sm:min-h-28 sm:gap-2 sm:p-2 sm:text-xs lg:min-h-32 fine-hover:hover:border-border",
				isCurrentMonth ? "" : "text-muted-foreground opacity-60",
				isCurrentDayCell
					? "bg-primary/10 font-medium text-foreground ring-1 ring-primary/60 ring-inset"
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

			{/* Mobile: the day's main poster */}
			<div className="flex min-h-0 flex-1 flex-col gap-1 sm:hidden">
				{primaryEvent && (
					<>
						<div className="min-h-0 w-full flex-1 overflow-hidden rounded-md bg-secondary">
							{primaryEvent.image ? (
								<Image
									alt={primaryEvent.name}
									className="h-full w-full object-cover"
									draggable={false}
									height={90}
									src={primaryEvent.image}
									width={60}
								/>
							) : (
								<div className="flex h-full w-full items-center justify-center">
									<span className="text-xs text-muted-foreground/70">
										{primaryEvent.name
											.charAt(0)
											.toUpperCase()}
									</span>
								</div>
							)}
						</div>
						{events.length > 1 && (
							<span className="flex justify-center">
								<span className="rounded-md bg-secondary px-1 text-[0.625rem] leading-tight font-semibold text-foreground tabular-nums">
									+{events.length - 1}
								</span>
							</span>
						)}
					</>
				)}
			</div>

			{/* Desktop: posters fill the card */}
			<div className="relative hidden min-h-0 flex-1 p-1 sm:block">
				{events.length === 1 ? (
					<div className="relative h-full w-full overflow-hidden rounded-md bg-secondary">
						{events[0].image ? (
							<Image
								alt={events[0].name}
								className="h-full w-full object-cover"
								draggable={false}
								height={180}
								src={events[0].image}
								width={120}
							/>
						) : (
							<div className="flex h-full w-full items-center justify-center p-1">
								<span className="truncate text-xs leading-tight text-muted-foreground/70">
									{events[0].name}
								</span>
							</div>
						)}
					</div>
				) : (
					events.length > 1 && (
						<div className="absolute inset-1 flex flex-col gap-1">
							{events.slice(0, 3).map((event) => (
								<div
									className="flex min-h-0 flex-1 items-center"
									key={event.movieEventId}
								>
									<div className="aspect-2/3 h-full overflow-hidden rounded-sm bg-secondary">
										{event.image ? (
											<Image
												alt={event.name}
												className="h-full w-full object-cover"
												height={180}
												src={event.image}
												width={120}
											/>
										) : (
											<div className="flex h-full w-full items-center justify-center">
												<span className="text-xs text-muted-foreground/70">
													{event.name
														.charAt(0)
														.toUpperCase()}
												</span>
											</div>
										)}
									</div>
								</div>
							))}
						</div>
					)
				)}
			</div>
		</CalendarGridDay>
	);
}
