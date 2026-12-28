import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { toast } from "@ui-sdk/react/toast";
import { Image } from "@unpic/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import MediaLogDetailsDialog from "@/components/media-log-details-dialog";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { useFullSheet } from "@/hooks/use-full-sheet";
import type { LibraryLog } from "@/lib/book-progress";
import { cn } from "@/lib/utils";
import type { ReadingLogEntry } from "@/types/reading-log-entry";

type Props = {
	dateKey: string | null;
	entries: ReadingLogEntry[];
	onAddBook?: () => void;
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

// A dialog that fills the screen on mobile and floats as a centered
// modal on sm:. Full height on mobile matches the media-log dialog; the
// bottom border returns on sm: so the centered panel keeps a uniform
// border.
const dialogContentClass =
	"top-auto right-0 bottom-0 left-0 m-0 flex h-auto max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col rounded-b-none border-0 bg-background pt-3 sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:border-border";

const parsePagesValue = (value: string): number | null => {
	const digits = value.replace(/\D/g, "");
	if (digits === "") {
		return null;
	}
	return parseInt(digits, 10);
};

export default function BookLogDayDetailsDialog({
	dateKey,
	entries,
	onAddBook,
	open,
	onOpenChange,
}: Props) {
	// The inline editor counts either the position the user reached by
	// this day ("total") or the pages read this day alone ("day").
	const [entryMode, setEntryMode] = useState<"total" | "day">("total");
	const [editingId, setEditingId] = useState<Id<"readingLogs"> | null>(null);
	const [draftPages, setDraftPages] = useState("");
	// Escape discards the draft, but the unmounting input still fires blur
	// right after — the flag stops that blur from committing the edit.
	const cancelEditRef = useRef(false);
	// Tapping a session's cover or title swaps this dialog for that
	// book's library details; the back arrow returns here.
	const [mediaLog, setMediaLog] = useState<LibraryLog | null>(null);
	// Long day lists stay capped until the user asks for the rest.
	const ENTRY_PREVIEW_COUNT = 6;
	const [showAllEntries, setShowAllEntries] = useState(false);

	// One modal at a time: opening the book's library details closes
	// this dialog, and its back arrow reopens it.
	const dayOpen = open && mediaLog === null;
	const { isFull, ref: sheetRef } = useFullSheet(dayOpen);

	const { data: libraryLogs = [] } = useQuery(convexQuery(api.logs.all));

	const logsByMediaId = useMemo(() => {
		const map = new Map<Id<"media">, LibraryLog>();
		// SAFETY: libraryLogs is already the api.logs.all payload shape.
		for (const log of libraryLogs as FunctionReturnType<
			typeof api.logs.all
		>) {
			map.set(log.dbMediaId, log);
		}
		return map;
	}, [libraryLogs]);

	// Hardware back closes the media details and returns here, before
	// this dialog ever leaves the stack.
	useDialogHistory(
		mediaLog !== null,
		() => setMediaLog(null),
		"book-log-media-details",
	);

	const openMediaDetails = (entry: ReadingLogEntry) => {
		setMediaLog(logsByMediaId.get(entry.dbMediaId) ?? null);
	};

	const updatePagesMutation = useMutation({
		mutationFn: useConvexMutation(api.readingLogs.updatePages),
		onSuccess: (result) => {
			if (result === "Session removed") {
				toast.success("Session removed");

				// A single-session view has nothing left to show once its
				// session is gone; the whole-day view can stay open.
				if (entries.length <= 1) {
					onOpenChange(false);
				}
				return;
			}

			if (result === "Position too low") {
				toast.error("Earlier days already show more pages read");
				return;
			}

			if (result === "Position too high") {
				toast.error("A later day already shows fewer pages read");
			}
		},
		onError: () => {
			toast.error("Something went wrong!");
		},
	});

	const cancelEdit = () => {
		cancelEditRef.current = true;
		setEditingId(null);
		setDraftPages("");
	};

	const commitPages = (entry: ReadingLogEntry) => {
		if (cancelEditRef.current) {
			cancelEditRef.current = false;
			return;
		}

		const parsed = parsePagesValue(draftPages);
		setEditingId(null);
		setDraftPages("");

		if (parsed === null) {
			return;
		}

		// Day mode records the physical count and the position moves by
		// the same amount; total mode asserts the position directly, and
		// the day's pages re-derive.
		if (entryMode === "day") {
			if (parsed === entry.pages) {
				return;
			}

			updatePagesMutation.mutate({
				readingLogId: entry.readingLogId,
				pages: parsed,
			});
			return;
		}

		if (parsed === (entry.pagesRead ?? entry.pages)) {
			return;
		}

		updatePagesMutation.mutate({
			readingLogId: entry.readingLogId,
			pagesRead: parsed,
		});
	};

	const startEdit = (entry: ReadingLogEntry) => {
		setEditingId(entry.readingLogId);
		setDraftPages(
			String(
				entryMode === "day"
					? entry.pages
					: (entry.pagesRead ?? entry.pages),
			),
		);
	};

	// The badge mirrors the edit prefill: the position reached by this
	// day in total mode, the physical count in day mode.
	const displayPages = (entry: ReadingLogEntry) =>
		entryMode === "day" ? entry.pages : (entry.pagesRead ?? entry.pages);

	const handleOpenChange = (nextOpen: boolean) => {
		if (!nextOpen) {
			cancelEdit();
		}
		onOpenChange(nextOpen);
	};

	useEffect(() => {
		if (open) {
			cancelEditRef.current = false;
			setShowAllEntries(false);
		}
	}, [open]);

	if (!dateKey) {
		return null;
	}

	const totalPages = entries.reduce((sum, entry) => sum + entry.pages, 0);
	const visibleEntries = showAllEntries
		? entries
		: entries.slice(0, ENTRY_PREVIEW_COUNT);

	return (
		<>
			<Dialog open={dayOpen} onOpenChange={handleOpenChange}>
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
							{entries.length > 0 &&
								`${entries.length} ${entries.length === 1 ? "book" : "books"}, ${totalPages} ${totalPages === 1 ? "page" : "pages"} read`}
						</DialogDescription>
					</header>

					<SegmentedControl
						aria-label="Count pages by"
						className="flex w-full max-w-full flex-none gap-2 border-0 bg-transparent p-0"
						value={entryMode}
						onValueChange={(next) => {
							if (next === "total" || next === "day") {
								setEntryMode(next);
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

					{entries.length > 0 ? (
						<ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
							{visibleEntries.map((entry) => (
								<li
									className="flex items-center gap-3 rounded-lg bg-secondary/40 p-2"
									key={entry.readingLogId}
								>
									<button
										aria-label={`View ${entry.name} details`}
										className="flex min-w-0 flex-1 items-center gap-3 text-left fine-hover:hover:bg-secondary/60"
										onClick={() => openMediaDetails(entry)}
										type="button"
									>
										<div className="aspect-2/3 w-11 shrink-0 overflow-hidden rounded-md bg-secondary">
											{entry.image ? (
												<Image
													alt={entry.name}
													className="h-full w-full object-cover"
													height={99}
													src={entry.image}
													width={66}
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
											<p className="truncate text-sm font-medium text-foreground">
												{entry.name}
											</p>
											{entry.creator && (
												<p className="truncate text-xs text-muted-foreground">
													{entry.creator}
												</p>
											)}
										</div>
									</button>

									{editingId === entry.readingLogId ? (
										<Input
											aria-label={`${
												entryMode === "day"
													? "Pages read this day"
													: "Pages read up to this day"
											} for ${entry.name}`}
											autoFocus
											className="w-16 bg-input/40 px-2 text-center text-xs tabular-nums"
											disabled={
												updatePagesMutation.isPending
											}
											inputMode="numeric"
											onBlur={() => commitPages(entry)}
											onChange={(event) =>
												setDraftPages(
													event.target.value,
												)
											}
											onKeyDown={(event) => {
												if (event.key === "Enter") {
													commitPages(entry);
												}
												if (event.key === "Escape") {
													cancelEdit();
												}
											}}
											value={draftPages}
										/>
									) : (
										<button
											aria-label={`Edit pages read for ${entry.name}`}
											className="shrink-0 rounded-full border border-border px-2 py-1 text-xs tabular-nums fine-hover:hover:bg-secondary"
											onClick={() => startEdit(entry)}
											type="button"
										>
											{displayPages(entry)}{" "}
											{displayPages(entry) === 1
												? "page"
												: "pages"}
										</button>
									)}
								</li>
							))}
						</ul>
					) : (
						<p className="py-2 text-center text-sm text-muted-foreground">
							No reading logged
						</p>
					)}

					{entries.length > ENTRY_PREVIEW_COUNT &&
						!showAllEntries && (
							<Button
								className="w-full"
								onClick={() => setShowAllEntries(true)}
								variant="ghost"
							>
								Show more
							</Button>
						)}

					{onAddBook && (
						<Button
							className="w-full"
							onClick={onAddBook}
							variant={entries.length > 0 ? "outline" : "default"}
						>
							<PlusIcon aria-hidden="true" className="size-4" />
							Add book
						</Button>
					)}
				</DialogContent>
			</Dialog>

			{/* The book's library details replaces this dialog; the back
			    arrow and hardware back both return here, while closing it
			    closes the whole flow. */}
			<MediaLogDetailsDialog
				log={mediaLog}
				onBack={() => setMediaLog(null)}
				open={mediaLog !== null}
				onOpenChange={(nextOpen) => {
					if (!nextOpen) {
						setMediaLog(null);
						handleOpenChange(false);
					}
				}}
			/>
		</>
	);
}
