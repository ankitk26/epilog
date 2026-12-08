import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { Button } from "@/components/button";
import { Skeleton } from "@/components/skeleton";
import { cn } from "@/lib/utils";

const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

// Mirrors the reading-log day card: day number plus a cover area.
function LogCellSkeleton({
	isCurrentMonth = false,
}: {
	isCurrentMonth?: boolean;
}) {
	return (
		<div
			className={cn(
				"col-span-1 flex min-h-14 flex-col gap-1 rounded-xl bg-card/70 p-1 sm:min-h-28 sm:gap-2 sm:p-2 lg:min-h-32 lg:p-3",
				isCurrentMonth ? "" : "opacity-50",
			)}
		>
			<Skeleton className="h-3 w-4" />
			{isCurrentMonth ? (
				<Skeleton className="min-h-0 w-full flex-1 rounded-md" />
			) : null}
		</div>
	);
}

export default function MediaBookLogLoadingState() {
	return (
		<div className="col-span-12 flex h-full flex-col gap-6">
			<div className="flex flex-wrap items-center justify-between gap-3 pb-2">
				<div className="flex items-center gap-1">
					<Button variant="outline" disabled>
						Current month
					</Button>
					<Button
						aria-label="Previous month"
						size="icon"
						variant="outline"
						disabled
					>
						<CaretLeftIcon aria-hidden="true" />
					</Button>
					<Button
						aria-label="Next month"
						size="icon"
						variant="outline"
						disabled
					>
						<CaretRightIcon aria-hidden="true" />
					</Button>
				</div>

				<h1 className="order-first px-0 text-2xl font-light tracking-tight text-foreground sm:order-none">
					{months[new Date().getMonth()]} {new Date().getFullYear()}
				</h1>
			</div>

			<div className="h-full rounded-xl bg-card/40 p-2 sm:p-3">
				<div className="grid grid-cols-7 gap-1 sm:gap-2">
					{weekDays.map((weekDay) => (
						<span
							key={weekDay}
							className="col-span-1 mb-2 text-center text-xs font-medium tracking-wide text-muted-foreground uppercase sm:mb-3"
						>
							{weekDay}
						</span>
					))}
					{Array.from({ length: 35 }).map((_, index) => (
						<LogCellSkeleton
							isCurrentMonth={index >= 3 && index < 31}
							key={`book-log-cell-skeleton-${index + 1}`}
						/>
					))}
				</div>
			</div>
		</div>
	);
}
