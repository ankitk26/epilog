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
import { statusLabel } from "@/lib/media-labels";
import { cn } from "@/lib/utils";
import type { LogStatus } from "@/types";
import { statusOrderByMediaType } from "@/types";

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

// A dialog that is a bottom sheet on mobile and a centered modal on sm:.
// On sm: the panel holds a fixed height and an explicit width so the
// status pills line up on one row and the panel stops resizing with its
// content. The bottom border returns on sm: so the centered panel keeps
// a uniform border.
const dialogContentClass =
	"top-auto right-0 bottom-0 left-0 m-0 flex translate-x-0 translate-y-0 flex-col rounded-none border border-b-0 border-border sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:h-[36rem] sm:w-[calc(100%-3rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border-b";

export default function BookLogAddSessionDialog({
	dateKey,
	onBack,
	onOpenChange,
	open,
}: Props) {
	const { data: logs = [] } = useQuery(convexQuery(api.logs.all));

	// The picker offers the library's books in any status except finished:
	// a forgotten day can also belong to a book not currently being read.
	// SAFETY: logs is already the api.logs.all payload shape, exactly what
	// the picker consumes.
	const books = useMemo(
		() =>
			(logs as FunctionReturnType<typeof api.logs.all>).filter(
				(log) =>
					log.metadata.type === "book" && log.status !== "finished",
			),
		[logs],
	);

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
	const [radioController] = useState(() =>
		createRadioGroupController<Id<"media">>(),
	);

	useEffect(() => {
		if (open) {
			// Most forgotten days belong to the book currently being read.
			const initialStatus = statusPills.includes("reading")
				? "reading"
				: (statusPills[0] ?? null);
			setSelectedStatus(initialStatus);
			setSelectedMediaId(
				initialStatus
					? (booksByStatus.get(initialStatus)?.[0]?.dbMediaId ?? null)
					: null,
			);
			setPages("");
			setTotalPages("");
			// The dialog stays mounted between opens, so land the focus on
			// the checked book right as it appears.
			radioController.focus();
		}
		// The picker rebuilds from the library snapshot on every open, so
		// the preselect depends on it by design.
	}, [open, dateKey, statusPills, booksByStatus, radioController]);

	const selectedBook = selectedMediaId
		? books.find((log) => log.dbMediaId === selectedMediaId)
		: undefined;
	const showTotalPages =
		selectedBook !== undefined && selectedBook.status !== "reading";

	const handleStatusChange = (next: LogStatus) => {
		setSelectedStatus(next);
		setSelectedMediaId(booksByStatus.get(next)?.[0]?.dbMediaId ?? null);
		setTotalPages("");
	};

	const handleSelectBook = (dbMediaId: Id<"media">) => {
		setSelectedMediaId(dbMediaId);
		// Starting a book from another status asks for its total pages;
		// prefill the count the log already holds.
		const log = books.find(
			(candidate) => candidate.dbMediaId === dbMediaId,
		);
		setTotalPages(
			log && log.status !== "reading" && log.pageCount !== undefined
				? String(log.pageCount)
				: "",
		);
	};

	const addSessionMutation = useMutation({
		mutationFn: useConvexMutation(api.readingLogs.addSession),
		onSuccess: (result) => {
			if (result === "Session added") {
				toast.success("Reading added");
				onOpenChange(false);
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

	const handleSave = () => {
		if (!selectedMediaId) {
			return;
		}

		const parsedTotal = showTotalPages ? parsePagesValue(totalPages) : null;

		addSessionMutation.mutate({
			dbMediaId: selectedMediaId,
			eventDate: dateKey,
			pages: parsePagesValue(pages) ?? 0,
			...(parsedTotal !== null &&
				parsedTotal > 0 && { pageCount: parsedTotal }),
		});
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogBackdrop className="bg-black/40 backdrop-blur-sm" />
			<DialogContent
				className={cn(dialogContentClass, "gap-5 p-6")}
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
						"flex shrink-0 flex-col gap-1",
						onBack ? "py-4 pr-10 pl-12" : "pr-10",
					)}
				>
					<DialogTitle className="text-xl leading-tight font-normal tracking-tight text-foreground">
						Add reading
					</DialogTitle>
					<DialogDescription className="text-sm text-muted-foreground">
						{formatDate(dateKey)}
					</DialogDescription>
				</header>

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
							className="flex max-h-64 flex-col gap-1 overflow-y-auto p-1 sm:max-h-none sm:min-h-0 sm:flex-1"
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

				<div className="flex shrink-0 items-end justify-between gap-3">
					{showTotalPages && (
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
								onFocus={(event) =>
									event.currentTarget.select()
								}
								placeholder="0"
								value={totalPages}
							/>
						</div>
					)}

					<div className="flex min-w-0 flex-1 flex-col gap-2">
						<label className="section-label" htmlFor="add-pages">
							Pages read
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
						onClick={handleSave}
					>
						Save
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
