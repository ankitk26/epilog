import { convexQuery } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { useQuery } from "@tanstack/react-query";
import type { FunctionReturnType } from "convex/server";
import CalendarDayCell from "@/components/calendar-day-cell";
import CalendarMonthView from "@/components/calendar-month-view";
import {
	calendarMonthNames,
	calendarMonths,
	monthDateKey,
} from "@/hooks/use-month-carousel";
import { buildDemoReadingLogGroups } from "@/lib/reading-log-demo";
import type { ReadingLogEntry } from "@/types/reading-log-entry";
import BookLogAddSessionDialog from "./book-log-add-session-dialog";
import BookLogDayDetailsDialog from "./book-log-day-details-dialog";
import BookLogMobileDayList from "./book-log-mobile-day-list";

export default function BookLogMonthGrid() {
	const { data: readingLogGroups = [] } = useQuery(
		convexQuery(api.readingLogs.getAll),
	);
	const { data: logs = [] } = useQuery(convexQuery(api.logs.all));

	// Demo-only preview: with no real history yet, dev builds render
	// November from the library's finished/reading books so the view can
	// be tried without seeding.
	const demoGroups =
		import.meta.env.DEV && readingLogGroups.length === 0
			? buildDemoReadingLogGroups(logs)
			: [];
	const sourceGroups =
		readingLogGroups.length > 0 ? readingLogGroups : demoGroups;

	const sessionsByDate = new Map<string, ReadingLogEntry[]>();

	// SAFETY: the Convex query and the demo builder share the getAll
	// day-group shape.
	for (const dayGroup of sourceGroups as FunctionReturnType<
		typeof api.readingLogs.getAll
	>) {
		const [eventDate, entries] = Object.entries(dayGroup)[0] ?? [];

		if (!eventDate || !entries) {
			continue;
		}

		// SAFETY: the generated day payload stores each date value as
		// reading log entries.
		sessionsByDate.set(eventDate, entries as ReadingLogEntry[]);
	}

	return (
		<CalendarMonthView
			addHistoryId="book-log-add-session"
			detailsHistoryId="book-log-day-details"
			entriesByDate={sessionsByDate}
			gridLabel={(month, year) =>
				`${calendarMonths[month]} ${year} reading log`
			}
			renderAddDialog={({ date, onBack, onClose }) => (
				<BookLogAddSessionDialog
					dateKey={monthDateKey(date.year, date.month, date.day)}
					onBack={onBack}
					onOpenChange={(open) => {
						if (!open) {
							onClose();
						}
					}}
					open={true}
				/>
			)}
			renderCell={({ cell, entries, isSelected, onActivate }) => {
				// The day's biggest read represents it; the rest count
				// behind the chip.
				const sorted = [...entries].sort((a, b) => b.pages - a.pages);
				const totalPages = entries.reduce(
					(sum, entry) => sum + entry.pages,
					0,
				);
				return (
					<CalendarDayCell
						ariaLabel={
							`${calendarMonthNames[cell.month]} ${cell.day}, ${cell.year}` +
							(entries.length > 0
								? `, ${totalPages} ${
										totalPages === 1 ? "page" : "pages"
									} read`
								: "")
						}
						col={cell.col}
						dateKey={cell.dateKey}
						endBadge={totalPages}
						entries={sorted}
						entryId={(entry) => entry.readingLogId}
						isCurrentMonth={cell.isCurrentMonth}
						isSelected={isSelected}
						key={cell.dateKey}
						label={cell.day}
						month={cell.month}
						onActivate={onActivate}
						row={cell.row}
						year={cell.year}
					/>
				);
			}}
			renderDayList={({ selectedDate, entries, openAdd }) => (
				<BookLogMobileDayList
					onAdd={openAdd}
					selectedDate={selectedDate}
					entries={entries}
				/>
			)}
			renderDetailsDialog={({ dateKey, entries, onAdd, onClose }) => (
				<BookLogDayDetailsDialog
					dateKey={dateKey}
					entries={entries}
					onAddBook={onAdd}
					onOpenChange={(open) => {
						if (!open) {
							onClose();
						}
					}}
					open={true}
				/>
			)}
			renderSummary={(view) => {
				// Month summary: everything logged inside the displayed
				// month only.
				const monthPrefix = `${view.year.toString().padStart(4, "0")}${(
					view.month + 1
				)
					.toString()
					.padStart(2, "0")}`;
				const monthBooks = new Set<string>();

				for (const [dateKey, entries] of sessionsByDate) {
					if (!dateKey.startsWith(monthPrefix)) {
						continue;
					}

					for (const entry of entries) {
						monthBooks.add(entry.name);
					}
				}

				if (monthBooks.size === 0) {
					return null;
				}

				return (
					<p className="meta-mono flex flex-wrap items-center gap-2 px-1">
						{monthBooks.size}{" "}
						{monthBooks.size === 1 ? "book" : "books"} read
					</p>
				);
			}}
		/>
	);
}
