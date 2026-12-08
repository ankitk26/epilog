import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { Button } from "@/components/button";
import { Skeleton } from "@/components/skeleton";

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
						<Skeleton
							className="col-span-1 min-h-14 rounded-xl sm:min-h-28 lg:min-h-32"
							key={`book-log-cell-skeleton-${index + 1}`}
						/>
					))}
				</div>
			</div>
		</div>
	);
}
