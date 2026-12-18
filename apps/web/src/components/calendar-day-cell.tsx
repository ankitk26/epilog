import { Image } from "@unpic/react";
import { CalendarGridDay } from "@/components/calendar-grid-parts";
import { cn } from "@/lib/utils";

// One calendar day cell for every media type's grid: the day number, the
// day's primary cover or poster, and the rest of the day's entries on a
// chip over it. A calendar declares its entries and their labels; the
// layout is shared logic.
type CalendarDayCellProps<T> = {
	col: number;
	row: number;
	dateKey: string;
	label: number;
	month: number;
	year: number;
	// The day's entries in display order: the first one is the cover the
	// cell shows, the rest count behind the chip and fill the desktop
	// stack.
	entries: T[];
	entryId: (entry: T) => string;
	ariaLabel: string;
	isCurrentMonth?: boolean;
	isSelected?: boolean;
	onActivate: (dateKey: string) => void;
	// An optional count beside the day number on desktop, like pages read.
	endBadge?: number;
};

export default function CalendarDayCell<
	T extends { name: string; image?: string | null },
>({
	col,
	dateKey,
	entries,
	entryId,
	isCurrentMonth = false,
	isSelected = false,
	label,
	month,
	onActivate,
	ariaLabel,
	row,
	year,
	endBadge,
}: CalendarDayCellProps<T>) {
	const today = new Date();

	const isDayToday =
		today.getDate() === label &&
		today.getMonth() === month &&
		today.getFullYear() === year;
	const isCurrentDayCell = isDayToday && isCurrentMonth;

	// The first entry represents the day; the rest show behind a +N chip.
	const primaryEntry = entries[0];

	return (
		<CalendarGridDay
			aria-label={ariaLabel}
			className={cn(
				"col-span-1 flex min-h-14 w-full cursor-pointer flex-col gap-1 overflow-hidden rounded-xl bg-card/70 p-2 text-left text-xs focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none focus-visible:ring-inset sm:min-h-28 sm:gap-2 sm:p-3 sm:text-xs lg:min-h-32 fine-hover:hover:border-border",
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
				{endBadge !== undefined && endBadge > 0 && (
					<span className="hidden rounded-full bg-primary px-1 text-xs leading-tight font-semibold text-primary-foreground tabular-nums sm:inline-flex">
						{endBadge}
					</span>
				)}
			</div>

			{/* Mobile: the day's main cover with the rest of the day's
			    entries on a chip over it, so the chip never steals height
			    from the cover and every cover in a row renders the same
			    size */}
			<div className="flex min-h-0 flex-1 flex-col sm:hidden">
				{primaryEntry && (
					<div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-md bg-secondary">
						{primaryEntry.image ? (
							<Image
								alt={primaryEntry.name}
								className="h-full w-full object-cover"
								draggable={false}
								height={90}
								src={primaryEntry.image}
								width={60}
							/>
						) : (
							<div className="flex h-full w-full items-center justify-center">
								<span className="text-xs text-muted-foreground/70">
									{primaryEntry.name.charAt(0).toUpperCase()}
								</span>
							</div>
						)}
						{entries.length > 1 && (
							<span className="absolute right-1 bottom-1 rounded-md bg-secondary/90 px-1 text-[0.625rem] leading-tight font-semibold text-foreground tabular-nums">
								+{entries.length - 1}
							</span>
						)}
					</div>
				)}
			</div>

			{/* Desktop: covers fill the card */}
			<div className="relative hidden min-h-0 flex-1 p-1 sm:block">
				{entries.length === 1 ? (
					<div className="relative h-full w-full overflow-hidden rounded-md bg-secondary">
						{entries[0].image ? (
							<Image
								alt={entries[0].name}
								className="h-full w-full object-cover"
								draggable={false}
								height={180}
								src={entries[0].image}
								width={120}
							/>
						) : (
							<div className="flex h-full w-full items-center justify-center p-1">
								<span className="truncate text-xs leading-tight text-muted-foreground/70">
									{entries[0].name}
								</span>
							</div>
						)}
					</div>
				) : (
					entries.length > 1 && (
						<div className="absolute inset-1 flex flex-col gap-1">
							{entries.slice(0, 3).map((entry) => (
								<div
									className="flex min-h-0 flex-1 items-center"
									key={entryId(entry)}
								>
									<div className="aspect-2/3 h-full overflow-hidden rounded-sm bg-secondary">
										{entry.image ? (
											<Image
												alt={entry.name}
												className="h-full w-full object-cover"
												draggable={false}
												height={180}
												src={entry.image}
												width={120}
											/>
										) : (
											<div className="flex h-full w-full items-center justify-center">
												<span className="text-xs text-muted-foreground/70">
													{entry.name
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
