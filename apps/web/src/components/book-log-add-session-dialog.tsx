import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
	ArrowLeftIcon,
	CaretDownIcon,
	CheckIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import {
	createRadioGroupController,
	Radio,
	RadioGroup,
} from "@ui-sdk/react/radio";
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { toast } from "@ui-sdk/react/toast";
import { Image } from "@unpic/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { useFullSheet } from "@/hooks/use-full-sheet";
import { getLocalDateKey } from "@/lib/local-date-key";
import { statusLabel } from "@/lib/media-labels";
import { cn } from "@/lib/utils";
import type { LogStatus } from "@/types";
import { statusOrderByMediaType } from "@/types";
import type { ReadingLogEntry } from "@/types/reading-log-entry";

type Props = {
	dateKey: string | null;
	// Present when the dialog was opened from a day's details view; the
	// button returns there instead of closing outright.
	onBack?: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
};

type LibraryLog = FunctionReturnType<typeof api.logs.all>[0];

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

const parsePagesValue = (value: string): number | null => {
	const digits = value.replace(/\D/g, "");
	if (digits === "") {
		return null;
	}
	return parseInt(digits, 10);
};

// A dialog that fills the screen on mobile and floats as a fixed-size
// centered modal on sm:. Full height on mobile matches the media-log
// dialog; the bottom border returns on sm: so the centered panel keeps a
// uniform border.
const dialogContentClass =
	"top-auto right-0 bottom-0 left-0 m-0 flex h-auto max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col rounded-b-none border-0 bg-background pt-3 sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:h-[36rem] sm:w-[calc(100%-3rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:border-border";

export default function BookLogAddSessionDialog({
	dateKey,
	onBack,
	onOpenChange,
	open,
}: Props) {
	const { isFull, ref: sheetRef } = useFullSheet(open);
	const { data: logs = [] } = useQuery(convexQuery(api.logs.all));
	const { data: readingLogGroups = [] } = useQuery(
		convexQuery(api.readingLogs.getAll),
	);

	// The picker offers the library's books in any status; a finished one
	// only joins for a day before the browser's local today, since its
	// reading belongs to the past.
	// SAFETY: logs is already the api.logs.all payload shape, exactly what
	// the picker consumes.
	const books = useMemo(
		() =>
			(logs as FunctionReturnType<typeof api.logs.all>).filter(
				(log) =>
					log.metadata.type === "book" &&
					(log.status !== "finished" ||
						(dateKey !== null &&
							/^\d{8}$/.test(dateKey) &&
							dateKey < getLocalDateKey())),
			),
		// dateKey picks the dialog's day, which decides the finished filter.
		[logs, dateKey],
	);

	// Every logged day for one book, in date order, for the "pages read
	// so far" prefill.
	const entriesByMediaId = useMemo(() => {
		const map = new Map<Id<"media">, ReadingLogEntry[]>();
		for (const dayGroup of readingLogGroups) {
			for (const entries of Object.values(dayGroup)) {
				// SAFETY: the getAll payload stores each date's entries as
				// reading log entries.
				for (const entry of entries as ReadingLogEntry[]) {
					const group = map.get(entry.dbMediaId) ?? [];
					group.push(entry);
					map.set(entry.dbMediaId, group);
				}
			}
		}
		for (const group of map.values()) {
			group.sort((a, b) => a.eventDate.localeCompare(b.eventDate));
		}
		return map;
	}, [readingLogGroups]);

	// Where the user stood by a given day: the latest position at or
	// before it ("atOrBefore", what a position save stores), or strictly
	// before it ("before", the base a day entry adds onto). Both fall
	// back to the book's seeded base.
	const positionByDay = (
		log: LibraryLog,
		dbMediaId: Id<"media">,
		mode: "atOrBefore" | "before" = "atOrBefore",
	): number => {
		const entries = entriesByMediaId.get(dbMediaId) ?? [];
		const found = [...entries]
			.reverse()
			.find((entry) =>
				dateKey === null
					? false
					: mode === "atOrBefore"
						? entry.eventDate <= dateKey
						: entry.eventDate < dateKey,
			);

		if (found?.pagesRead !== undefined) {
			return found.pagesRead;
		}

		return log.seededPagesRead ?? 0;
	};

	const booksByStatus = useMemo(() => {
		const groups = new Map<LogStatus, LibraryLog[]>();
		for (const log of books) {
			const group = groups.get(log.status) ?? [];
			group.push(log);
			groups.set(log.status, group);
		}
		return groups;
	}, [books]);

	const statusPills = useMemo(
		() => statusOrderByMediaType.book.filter((s) => booksByStatus.has(s)),
		[booksByStatus],
	);

	const [selectedStatus, setSelectedStatus] = useState<LogStatus | null>(
		null,
	);
	const [selectedMediaId, setSelectedMediaId] = useState<Id<"media"> | null>(
		null,
	);
	const [pages, setPages] = useState("");
	const [totalPages, setTotalPages] = useState("");
	// The pages field counts either the position the user reached by this
	// day ("total") or the pages read this day alone ("day") — a re-read
	// can outrun the position, so the day's own count is its own entry.
	const [entryMode, setEntryMode] = useState<"total" | "day">("total");
	const [radioController] = useState(() =>
		createRadioGroupController<Id<"media">>(),
	);

	const prefillForBook = (dbMediaId: Id<"media">, mode: "total" | "day") => {
		// Total pages come from the log. The pages prefill follows the
		// entry mode: where the user stood by this day, or the day's own
		// count the save will replace.
		const log = books.find(
			(candidate) => candidate.dbMediaId === dbMediaId,
		);
		setTotalPages(
			log && log.pageCount !== undefined ? String(log.pageCount) : "",
		);

		if (mode === "total") {
			setPages(log ? String(positionByDay(log, dbMediaId)) : "");
			return;
		}

		const dayEntry = (entriesByMediaId.get(dbMediaId) ?? []).find(
			(entry) => entry.eventDate === dateKey,
		);
		setPages(dayEntry ? String(dayEntry.pages) : "");
	};

	const handleEntryModeChange = (mode: "total" | "day") => {
		setEntryMode(mode);
		// The field now counts a different quantity: prefill it with the
		// selected book's own value for the mode.
		if (selectedMediaId) {
			prefillForBook(selectedMediaId, mode);
		}
	};

	useEffect(() => {
		if (open) {
			// Most forgotten days belong to the book currently being read.
			const initialStatus = statusPills.includes("reading")
				? "reading"
				: (statusPills[0] ?? null);
			const initialLog = initialStatus
				? booksByStatus.get(initialStatus)?.[0]
				: undefined;
			setSelectedStatus(initialStatus);
			setSelectedMediaId(initialLog?.dbMediaId ?? null);
			if (initialLog) {
				prefillForBook(initialLog.dbMediaId, entryMode);
			} else {
				setPages("");
				setTotalPages("");
			}
			// The dialog stays mounted between opens, so land the focus on
			// the checked book right as it appears.
			radioController.focus();
		}
		// The picker rebuilds from the library snapshot on every open, so
		// the preselect depends on it by design.
	}, [
		open,
		dateKey,
		statusPills,
		booksByStatus,
		radioController,
		entriesByMediaId,
		entryMode,
	]);

	const handleStatusChange = (next: LogStatus) => {
		setSelectedStatus(next);
		// Switching status picks the group's first book; prefilling keeps
		// the fields in sync with the new selection.
		const firstLog = booksByStatus.get(next)?.[0];
		setSelectedMediaId(firstLog?.dbMediaId ?? null);
		if (firstLog) {
			prefillForBook(firstLog.dbMediaId, entryMode);
		} else {
			setPages("");
			setTotalPages("");
		}
	};

	const handleSelectBook = (dbMediaId: Id<"media">) => {
		setSelectedMediaId(dbMediaId);
		prefillForBook(dbMediaId, entryMode);
	};

	const addSessionMutation = useMutation({
		mutationFn: useConvexMutation(api.readingLogs.addSession),
		onSuccess: (result) => {
			if (
				result === "Session added" ||
				result === "Session updated" ||
				result === "Session removed"
			) {
				toast.success(
					result === "Session added"
						? "Reading added"
						: result === "Session removed"
							? "Session removed"
							: "Day updated",
				);
				onOpenChange(false);
				return;
			}

			if (result === "Book updated") {
				toast.success("Book updated");
				onOpenChange(false);
				return;
			}

			if (result === "Position too low") {
				toast.error("Earlier days already show more pages read");
				return;
			}

			if (result === "Position too high") {
				toast.error("A later day already shows fewer pages read");
				return;
			}

			toast.error(
				result === "Already logged"
					? "This book already has pages logged for that day"
					: "This book is finished",
			);
		},
		onError: () => {
			toast.error("Something went wrong!");
		},
	});

	if (!dateKey) {
		return null;
	}

	// Day mode's save moves the position by the day's count — show where
	// it lands, so a re-read is noticed rather than swallowed.
	let helperText: string | null = null;
	if (entryMode === "day" && selectedMediaId) {
		const log = books.find(
			(candidate) => candidate.dbMediaId === selectedMediaId,
		);
		const parsed = parsePagesValue(pages);
		if (log && parsed !== null && parsed > 0) {
			helperText = `You'll be at ${
				positionByDay(log, selectedMediaId, "before") + parsed
			} pages in total`;
		}
	}

	const handleSave = () => {
		if (!selectedMediaId || addSessionMutation.isPending) {
			return;
		}

		const parsedTotal = parsePagesValue(totalPages);
		const parsedPages = parsePagesValue(pages);

		// An empty field changes nothing.
		if (parsedPages === null) {
			return;
		}

		addSessionMutation.mutate({
			dbMediaId: selectedMediaId,
			eventDate: dateKey,
			// Day mode records the physical count and the position moves by
			// the same amount; total mode asserts the position directly.
			...(entryMode === "day"
				? { pages: parsedPages }
				: { pagesRead: parsedPages }),
			// The future guard runs against the browser's local date.
			localToday: getLocalDateKey(),
			...(parsedTotal !== null &&
				parsedTotal > 0 && { pageCount: parsedTotal }),
		});
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogBackdrop className="bg-black/40 backdrop-blur-sm" />
			<DialogContent
				ref={sheetRef}
				className={cn(
					dialogContentClass,
					"gap-5 p-6",
					isFull ? "rounded-none" : "rounded-t-2xl",
				)}
				style={{
					paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
				}}
			>
				{onBack && (
					<Button
						aria-label="Go back"
						className="absolute top-4 left-4 z-20 bg-secondary"
						onClick={onBack}
						size="icon-sm"
						variant="ghost"
					>
						<ArrowLeftIcon aria-hidden="true" />
					</Button>
				)}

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

				<header
					className={cn(
						"flex shrink-0 flex-col gap-1 pr-10",
						// The back arrow floats above the header, so the
						// title clears it instead of hugging it.
						onBack && "pt-8 pb-4",
					)}
				>
					<DialogTitle className="text-xl leading-tight font-normal tracking-tight text-foreground">
						Add reading
					</DialogTitle>
					<DialogDescription className="text-sm text-muted-foreground">
						{formatDate(dateKey)}
					</DialogDescription>
				</header>

				<SegmentedControl
					aria-label="Count pages by"
					className="flex w-full max-w-full flex-none gap-2 border-0 bg-transparent p-0 [--ui-background:var(--primary)] [--ui-foreground:var(--foreground)] [--ui-muted-foreground:var(--muted-foreground)]"
					value={entryMode}
					onValueChange={(next) => {
						if (next === "total" || next === "day") {
							handleEntryModeChange(next);
						}
					}}
				>
					<SegmentedControlIndicator className="rounded-md transition-[top,left,width,height] duration-200 ease-out data-[activation-direction=none]:transition-none" />
					<SegmentedControlItem
						className="flex-1 gap-1 rounded-md text-xs data-checked:text-primary-foreground"
						value="total"
					>
						Total so far
					</SegmentedControlItem>
					<SegmentedControlItem
						className="flex-1 gap-1 rounded-md text-xs data-checked:text-primary-foreground"
						value="day"
					>
						That day
					</SegmentedControlItem>
				</SegmentedControl>

				{books.length > 0 ? (
					<>
						<SegmentedControl
							aria-label="Filter by status"
							className="hidden max-w-full gap-2 overflow-x-auto border-0 bg-transparent p-0 [--ui-background:var(--primary)] [--ui-foreground:var(--foreground)] [--ui-muted-foreground:var(--muted-foreground)] sm:inline-flex"
							value={selectedStatus}
							onValueChange={(next) => {
								if (next) {
									handleStatusChange(next);
								}
							}}
						>
							<SegmentedControlIndicator className="rounded-md transition-[top,left,width,height] duration-200 ease-out data-[activation-direction=none]:transition-none" />
							{statusPills.map((status) => {
								const isActive = selectedStatus === status;

								return (
									<SegmentedControlItem
										className="flex-none gap-1 rounded-md text-xs data-checked:text-primary-foreground"
										key={status}
										value={status}
									>
										{statusLabel(status, "book")}
										<span
											className={cn(
												"flex min-w-5 items-center justify-center rounded-full px-1 text-xs leading-none",
												isActive
													? "bg-primary-foreground/20 text-primary-foreground"
													: "bg-secondary text-muted-foreground",
											)}
										>
											{booksByStatus.get(status)?.length}
										</span>
									</SegmentedControlItem>
								);
							})}
						</SegmentedControl>

						<Menu
							onAction={(action) => {
								// SAFETY: menu values are the status keys
								// from statusOrderByMediaType, so action is a
								// LogStatus.
								handleStatusChange(action as LogStatus);
							}}
						>
							<MenuTrigger
								render={
									<Button
										aria-label="Filter by status"
										className="w-full justify-between sm:hidden"
										size="sm"
										variant="outline"
									/>
								}
							>
								{selectedStatus
									? statusLabel(selectedStatus, "book")
									: "Status"}
								<CaretDownIcon
									aria-hidden="true"
									className="size-3 opacity-70"
								/>
							</MenuTrigger>

							<MenuContent
								align="end"
								className="z-50 min-w-40 rounded-lg border border-border bg-popover p-1 text-popover-foreground"
							>
								{statusPills.map((status) => {
									const isActive = selectedStatus === status;

									return (
										<MenuItem
											className={cn(
												"flex min-h-7 cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-xs outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground",
												isActive &&
													"bg-primary text-primary-foreground data-highlighted:bg-primary data-highlighted:text-primary-foreground",
											)}
											key={status}
											value={status}
										>
											{isActive && (
												<CheckIcon
													aria-hidden="true"
													className="size-3 shrink-0"
												/>
											)}
											{statusLabel(status, "book")}
											<span
												className={cn(
													"ml-auto flex min-w-5 items-center justify-center rounded-full px-1 text-xs leading-none",
													isActive
														? "bg-primary-foreground/20 text-primary-foreground"
														: "bg-secondary text-muted-foreground",
												)}
											>
												{
													booksByStatus.get(status)
														?.length
												}
											</span>
										</MenuItem>
									);
								})}
							</MenuContent>
						</Menu>

						<RadioGroup
							aria-label="Books"
							className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-1"
							controller={radioController}
							value={selectedMediaId}
							onValueChange={(next) => {
								if (next) {
									handleSelectBook(next);
								}
							}}
						>
							{(selectedStatus
								? (booksByStatus.get(selectedStatus) ?? [])
								: []
							).map((log) => {
								const coverUrl =
									log.customImage ?? log.metadata.image;

								return (
									<Radio
										key={log._id}
										render={(props, state) => (
											<button
												{...props}
												className={cn(
													"flex h-auto w-full items-center justify-start gap-3 rounded-lg border-0 p-2 text-left",
													state.checked
														? "bg-primary/10 ring-1 ring-primary/60"
														: "bg-secondary/40 fine-hover:hover:bg-secondary",
												)}
											>
												<div className="aspect-2/3 w-9 shrink-0 overflow-hidden rounded-md bg-secondary">
													{coverUrl ? (
														<Image
															alt={
																log.metadata
																	.name
															}
															className="h-full w-full object-cover"
															height={81}
															src={coverUrl}
															width={54}
														/>
													) : (
														<div className="flex h-full w-full items-center justify-center">
															<span className="text-xs text-muted-foreground/50">
																{log.metadata.name
																	.charAt(0)
																	.toUpperCase()}
															</span>
														</div>
													)}
												</div>

												<div className="min-w-0 flex-1">
													<p className="truncate text-sm font-medium text-foreground">
														{log.metadata.name}
													</p>
													{log.metadata.creator && (
														<p className="truncate text-xs text-muted-foreground">
															{
																log.metadata
																	.creator
															}
														</p>
													)}
													{log.pageCount !==
														undefined && (
														<p className="text-xs text-muted-foreground tabular-nums">
															{log.pageCount}{" "}
															{log.pageCount === 1
																? "page"
																: "pages"}
														</p>
													)}
												</div>
											</button>
										)}
										value={log.dbMediaId}
									/>
								);
							})}
						</RadioGroup>
					</>
				) : (
					<p className="py-4 text-center text-sm text-muted-foreground">
						Add a book to your library first.
					</p>
				)}

				<form
					className="flex shrink-0 items-end justify-between gap-3"
					onSubmit={(event) => {
						// Enter in either field saves, like pressing Save.
						event.preventDefault();
						handleSave();
					}}
				>
					<div className="flex min-w-0 flex-1 flex-col gap-2">
						<label
							className="section-label"
							htmlFor="add-total-pages"
						>
							Total pages
						</label>
						<Input
							className="bg-input/40 text-center text-sm tabular-nums"
							id="add-total-pages"
							inputMode="numeric"
							onChange={(event) =>
								setTotalPages(event.target.value)
							}
							onFocus={(event) => event.currentTarget.select()}
							placeholder="0"
							value={totalPages}
						/>
					</div>

					<div className="flex min-w-0 flex-1 flex-col gap-2">
						<label className="section-label" htmlFor="add-pages">
							{entryMode === "day"
								? "Pages read this day"
								: "Pages read so far"}
						</label>
						<Input
							className="bg-input/40 text-center text-sm tabular-nums"
							id="add-pages"
							inputMode="numeric"
							onChange={(event) => setPages(event.target.value)}
							onFocus={(event) => event.currentTarget.select()}
							placeholder="0"
							value={pages}
						/>
					</div>

					<Button
						className="flex-none"
						disabled={
							!selectedMediaId || addSessionMutation.isPending
						}
						type="submit"
					>
						Save
					</Button>
				</form>

				{helperText !== null && (
					<p className="shrink-0 text-center text-xs text-muted-foreground tabular-nums">
						{helperText}
					</p>
				)}
			</DialogContent>
		</Dialog>
	);
}
