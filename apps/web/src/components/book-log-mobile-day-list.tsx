import { Image } from "@unpic/react";
import { useState } from "react";
import { Button } from "@/components/button";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import type { ReadingLogEntry } from "@/types/reading-log-entry";
import BookLogDayDetailsDialog from "./book-log-day-details-dialog";

type Props = {
	entries: ReadingLogEntry[];
	onAdd: () => void;
	selectedDate: { day: number; month: number; year: number } | null;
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

export default function BookLogMobileDayList({
	entries,
	onAdd,
	selectedDate,
}: Props) {
	const [detailsOpen, setDetailsOpen] = useState(false);
	// Tapping a session scopes the details dialog to that one session —
	// the day list already shows every session, so reopening the whole
	// day there would just repeat it.
	const [selectedEntryId, setSelectedEntryId] = useState<
		ReadingLogEntry["readingLogId"] | null
	>(null);

	useDialogHistory(
		detailsOpen,
		() => setDetailsOpen(false),
		"book-log-mobile-day",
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
	const dateKey = `${selectedDate.year.toString().padStart(4, "0")}${(
		selectedDate.month + 1
	)
		.toString()
		.padStart(2, "0")}${selectedDate.day.toString().padStart(2, "0")}`;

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
					{entries.length > 0 && (
						<Button
							aria-label="Add reading"
							onClick={onAdd}
							size="sm"
							variant="outline"
						>
							Add reading
						</Button>
					)}
				</div>

				<div className="flex flex-col gap-2">
					{entries.length === 0 ? (
						<>
							<div className="px-2 py-2 text-center text-sm text-muted-foreground">
								No reading on {months[selectedDate.month]}{" "}
								{selectedDate.day}
							</div>
							<button
								className="mx-auto rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground fine-hover:hover:bg-secondary"
								onClick={onAdd}
								type="button"
							>
								Add reading
							</button>
						</>
					) : (
						entries.map((entry) => (
							<button
								className="flex items-center gap-3 rounded-lg bg-card px-3 py-3 text-left fine-hover:hover:bg-secondary"
								key={entry.readingLogId}
								onClick={() => {
									setSelectedEntryId(entry.readingLogId);
									setDetailsOpen(true);
								}}
								type="button"
							>
								<div className="aspect-2/3 w-10 shrink-0 overflow-hidden rounded-md bg-secondary">
									{entry.image ? (
										<Image
											alt={entry.name}
											className="h-full w-full object-cover"
											height={90}
											src={entry.image}
											width={60}
										/>
									) : (
										<div className="flex h-full w-full items-center justify-center">
											<span className="text-xs text-muted-foreground/50">
												{entry.name
													.charAt(0)
													.toUpperCase()}
											</span>
										</div>
									)}
								</div>

								<div className="min-w-0 flex-1">
									<h4 className="truncate text-base font-medium text-foreground">
										{entry.name}
									</h4>
									<p className="text-xs text-muted-foreground tabular-nums">
										{entry.pages}{" "}
										{entry.pages === 1 ? "page" : "pages"}
									</p>
								</div>
							</button>
						))
					)}
				</div>
			</div>

			<BookLogDayDetailsDialog
				dateKey={dateKey}
				entries={
					selectedEntryId
						? entries.filter(
								(entry) =>
									entry.readingLogId === selectedEntryId,
							)
						: []
				}
				open={detailsOpen}
				onOpenChange={(open) => {
					if (!open) {
						setDetailsOpen(false);
						setSelectedEntryId(null);
					}
				}}
			/>
		</>
	);
}
