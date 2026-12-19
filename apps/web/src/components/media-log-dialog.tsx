import {
	ArrowLeftIcon,
	SpinnerIcon,
	TrashSimpleIcon,
	XIcon,
} from "@phosphor-icons/react";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
} from "@ui-sdk/react/dialog";
import {
	createRadioGroupController,
	Radio,
	RadioGroup,
} from "@ui-sdk/react/radio";
import { Toolbar, ToolbarButton, ToolbarGroup } from "@ui-sdk/react/toolbar";
import { Image } from "@unpic/react";
import type {
	ChangeEvent,
	FocusEvent,
	KeyboardEvent,
	ReactNode,
	Ref,
} from "react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Progress } from "@/components/progress";
import TvSeasonProgress, {
	type TvSeason,
} from "@/components/tv-season-progress";
import { useFullSheet } from "@/hooks/use-full-sheet";
import { creatorPhrase } from "@/lib/creator-phrase";
import {
	getStatusIcon,
	shouldShowReleaseYear,
	statusLabel,
} from "@/lib/media-labels";
import { cn } from "@/lib/utils";
import type { LogStatus, MediaType } from "@/types";
import { statusOrderByMediaType } from "@/types";

export type MediaLogDialogMedia = {
	creator?: string | null;
	imageUrl: string | undefined | null;
	name: string;
	releaseYear: number | null;
	type: MediaType;
};

export type MediaLogDialogValues = {
	episodesWatchedBySeason?: readonly number[];
	pageCount: number | undefined;
	pagesRead: number | undefined;
	status: LogStatus | null;
};

type MediaLogDialogProps = {
	// Replaces the default form body — used by the details dialog to swap
	// in the cover picker.
	body?: ReactNode;
	deleteLabel?: string;
	initialEpisodesWatchedBySeason?: readonly number[];
	initialPageCount?: number;
	initialPagesRead?: number;
	initialStatus?: LogStatus | null;
	isDeleting?: boolean;
	isSubmitting?: boolean;
	media: MediaLogDialogMedia;
	// "add" creates a new library entry, "edit" updates an existing one.
	mode: "add" | "edit";
	onDelete?: () => void;
	// Present when the dialog sits on top of another view (e.g. a
	// calendar day's details); the back arrow returns there instead of
	// only closing.
	onBack?: () => void;
	onOpenChange: (open: boolean) => void;
	onSubmit: (values: MediaLogDialogValues) => void;
	open: boolean;
	posterAction?: ReactNode;
	// TMDB season list for tv progress; without it the season section
	// stays hidden even for a tracking status.
	seasons?: TvSeason[];
	statusNote?: string;
	submitLabel: string;
	submittingLabel: string;
};

/**
 * The single media-log dialog used by both the "add to library" flow and
 * the "edit log" flow. Every visual decision lives here so the two entry
 * points stay identical — they only differ in the data they pass and in
 * the actions they expose.
 */
export default function MediaLogDialog({
	body,
	deleteLabel,
	initialEpisodesWatchedBySeason,
	initialPageCount,
	initialPagesRead,
	initialStatus,
	isDeleting,
	isSubmitting,
	media,
	mode,
	onDelete,
	onBack,
	onOpenChange,
	onSubmit,
	open,
	posterAction,
	seasons,
	statusNote,
	submitLabel,
	submittingLabel,
}: MediaLogDialogProps) {
	const { isFull, ref: sheetRef } = useFullSheet(open);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogBackdrop className="backdrop-blur-sm" />
			<DialogContent
				ref={sheetRef}
				className={cn(
					"safe-area-bottom top-auto right-0 bottom-0 left-0 m-0 flex h-auto max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col rounded-b-none border-0 bg-background p-0 pt-3 sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:h-auto sm:max-h-[92dvh] sm:w-[calc(100%-3rem)] sm:max-w-5xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl",
					isFull ? "rounded-none" : "rounded-t-2xl",
				)}
				initialFocus="none"
			>
				{body ?? (
					<MediaLogDialogForm
						deleteLabel={deleteLabel}
						initialEpisodesWatchedBySeason={
							initialEpisodesWatchedBySeason
						}
						initialPageCount={initialPageCount}
						initialPagesRead={initialPagesRead}
						initialStatus={initialStatus}
						isDeleting={isDeleting}
						isSubmitting={isSubmitting}
						media={media}
						mode={mode}
						onDelete={onDelete}
						onBack={onBack}
						onOpenChange={onOpenChange}
						onSubmit={onSubmit}
						posterAction={posterAction}
						seasons={seasons}
						statusNote={statusNote}
						submitLabel={submitLabel}
						submittingLabel={submittingLabel}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}

function MediaLogDialogForm({
	deleteLabel,
	initialEpisodesWatchedBySeason,
	initialPageCount,
	initialPagesRead,
	initialStatus,
	isDeleting,
	isSubmitting,
	media,
	mode,
	onDelete,
	onBack,
	onOpenChange,
	onSubmit,
	posterAction,
	seasons,
	statusNote,
	submitLabel,
	submittingLabel,
}: Omit<MediaLogDialogProps, "body" | "open">) {
	const [status, setStatus] = useState<LogStatus | null>(
		initialStatus ?? null,
	);
	const [pageCount, setPageCount] = useState<number | undefined>(
		initialPageCount,
	);
	const [pagesRead, setPagesRead] = useState<number | undefined>(
		initialPagesRead,
	);
	const [episodesWatchedBySeason, setEpisodesWatchedBySeason] = useState<
		readonly number[] | undefined
	>(initialEpisodesWatchedBySeason);

	const seasonList = seasons ?? [];

	const title = media.name || "Untitled";
	const isBookWithProgress =
		media.type === "book" && (status === "reading" || status === "paused");
	const hasValidPageProgress =
		pageCount === undefined ||
		(pageCount > 0 && (pagesRead ?? 0) <= pageCount);
	// While the progress field is visible, an empty "pages read" input
	// means 0, not "leave unchanged" — otherwise a reset could never be
	// saved, because the backend treats a missing value as "keep the old
	// one". The raw state stays undefined so the input can display empty.
	const effectivePagesRead = isBookWithProgress
		? (pagesRead ?? 0)
		: pagesRead;
	// Episode progress is a tv concern: it shows while watching or
	// paused, and a completed show reads as fully watched until stored
	// values say otherwise.
	const tracksEpisodes =
		media.type === "tv" &&
		seasonList.length > 0 &&
		(status === "watching" ||
			status === "paused" ||
			status === "completed");
	const effectiveEpisodesWatchedBySeason =
		episodesWatchedBySeason ??
		(status === "completed" && seasonList.length > 0
			? seasonList.map((season) => season.episodeCount)
			: undefined);
	const sameWatchList = (
		a: readonly number[] | undefined,
		b: readonly number[] | undefined,
	) =>
		a === b ||
		(a !== undefined &&
			b !== undefined &&
			a.length === b.length &&
			a.every((value, index) => value === b[index]));
	const hasChanges =
		status !== (initialStatus ?? null) ||
		pageCount !== initialPageCount ||
		effectivePagesRead !== initialPagesRead ||
		(tracksEpisodes &&
			!sameWatchList(
				episodesWatchedBySeason,
				initialEpisodesWatchedBySeason,
			));
	// Adding a new entry only needs a status; editing one is saved once
	// something actually changed. Both modes still require valid page
	// progress, otherwise the backend InvalidPageCount rejection reaches the
	// user only as a generic error toast.
	const canSubmit =
		mode === "add"
			? status !== null && hasValidPageProgress
			: hasChanges && hasValidPageProgress;
	const progressPercent =
		isBookWithProgress && pageCount !== undefined && pageCount > 0
			? Math.min(100, Math.round(((pagesRead ?? 0) / pageCount) * 100))
			: undefined;

	const handleSubmit = () => {
		if (!status) return;

		// Stored values go out as-is; a completed show with nothing stored
		// yet submits its full counts, like a finished book jumping to the
		// page count.
		const shouldSendEpisodes =
			tracksEpisodes &&
			(episodesWatchedBySeason !== undefined || status === "completed");

		onSubmit({
			pageCount,
			pagesRead: effectivePagesRead,
			status,
			...(shouldSendEpisodes && {
				episodesWatchedBySeason:
					effectiveEpisodesWatchedBySeason ?? seasonList.map(() => 0),
			}),
		});
	};

	const handleStatusChange = (next: LogStatus) => {
		setStatus(next);
		// Marking a show completed fills every season to its episode count,
		// mirroring a book finished at its page count.
		if (next === "completed" && seasonList.length > 0) {
			setEpisodesWatchedBySeason(
				seasonList.map((season) => season.episodeCount),
			);
		}
	};

	const handleSeasonWatchChange = (index: number, value: number) => {
		setEpisodesWatchedBySeason((prev) => {
			const next = seasonList.map((_, i) => prev?.[i] ?? 0);
			next[index] = value;
			return next;
		});
	};

	const statusListRef = useRef<HTMLDivElement>(null);
	const posterActionRef = useRef<HTMLDivElement>(null);
	const cancelRef = useRef<HTMLButtonElement>(null);
	const saveRef = useRef<HTMLButtonElement>(null);
	// The focus rule speaks in statuses: changed status targets Save,
	// unchanged targets Cancel, and a Save that can't submit falls back too.
	const statusChanged = status !== (initialStatus ?? null);

	const focusActionRow = () => {
		const target = statusChanged && canSubmit ? saveRef : cancelRef;
		target.current?.focus();
	};

	const lastStatusRadio = () => {
		const radios =
			statusListRef.current?.querySelectorAll<HTMLButtonElement>(
				"[data-slot='radio']:not([data-disabled])",
			);
		return radios?.[radios.length - 1] ?? null;
	};

	const handleStatusKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key !== "ArrowDown") return;
		if (event.target === lastStatusRadio()) {
			event.preventDefault();
			focusActionRow();
		}
	};

	const handleActionsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === "ArrowUp") {
			const lastRadio = lastStatusRadio();
			if (lastRadio) {
				event.preventDefault();
				lastRadio.focus();
			}
			return;
		}
		// The poster action sits outside the toolbar, so left from the first
		// action reaches it by hand.
		if (event.key === "ArrowLeft" && posterActionRef.current) {
			const first = event.currentTarget.querySelector<HTMLButtonElement>(
				"[data-slot='toolbar-button']",
			);
			if (first && event.target === first) {
				event.preventDefault();
				posterActionRef.current
					.querySelector<HTMLElement>("button, a")
					?.focus();
			}
		}
	};

	const handlePosterActionKeyDown = (
		event: KeyboardEvent<HTMLDivElement>,
	) => {
		if (event.key === "ArrowUp") {
			const lastRadio = lastStatusRadio();
			if (lastRadio) {
				event.preventDefault();
				lastRadio.focus();
			}
			return;
		}
		if (event.key === "ArrowRight") {
			const first = event.currentTarget
				.closest("form")
				?.querySelector<HTMLButtonElement>(
					"[data-slot='toolbar-button']",
				);
			if (first) {
				event.preventDefault();
				first.focus();
			}
		}
	};

	return (
		<form
			className="relative flex min-h-0 flex-1 flex-col"
			onSubmit={(event) => {
				event.preventDefault();
				handleSubmit();
			}}
		>
			<DialogClose
				render={
					<Button
						className="absolute top-3 right-3 z-10"
						size="icon-sm"
						variant="ghost"
					/>
				}
			>
				<XIcon />
				<span className="sr-only">Close</span>
			</DialogClose>

			{onBack && (
				<Button
					aria-label="Go back"
					className="absolute top-3 left-3 z-10"
					onClick={onBack}
					size="icon-sm"
					variant="ghost"
				>
					<ArrowLeftIcon />
					<span className="sr-only">Back</span>
				</Button>
			)}

			<div className="min-h-0 flex-1 overflow-y-auto pb-4 sm:pb-6">
				<div className="relative grid gap-6 p-4 sm:gap-8 sm:p-6 md:grid-cols-[16rem_1fr] lg:grid-cols-[18rem_1fr]">
					<aside
						className={cn(
							"flex justify-center gap-4 md:flex-col md:justify-start",
							// On md+ the poster fills the left column, so it
							// drops below the floating back arrow.
							onBack && "md:mt-8",
						)}
					>
						<div className="flex w-28 shrink-0 flex-col gap-2 md:w-full">
							<MediaLogPoster
								imageUrl={media.imageUrl}
								title={title}
							/>
							{posterAction && (
								<div
									onKeyDown={handlePosterActionKeyDown}
									ref={posterActionRef}
								>
									{posterAction}
								</div>
							)}
						</div>
					</aside>

					<div className="flex min-w-0 flex-col gap-6">
						<MediaLogDialogHeader
							creator={media.creator}
							mediaType={media.type}
							releaseYear={media.releaseYear}
							statusNote={statusNote}
							title={title}
						/>

						<section className="flex flex-col gap-3">
							<h3 className="display-serif text-lg text-foreground">
								Status
							</h3>
							<MediaLogStatusList
								disabled={isSubmitting}
								mediaType={media.type}
								onChange={handleStatusChange}
								onKeyDown={handleStatusKeyDown}
								ref={statusListRef}
								value={status}
							/>
						</section>

						{isBookWithProgress && (
							<ReadingProgressSection
								error={
									pagesRead !== undefined &&
									pageCount !== undefined &&
									pagesRead > pageCount
										? "Pages read cannot exceed total pages."
										: undefined
								}
								progressPercent={progressPercent}
							>
								<div className="grid grid-cols-2 gap-3">
									<ReadingProgressField
										id="total-pages"
										label="Total pages"
										onChange={(event) =>
											setPageCount(
												parsePageValue(
													event.target.value,
												),
											)
										}
										onFocus={(event) =>
											event.currentTarget.select()
										}
										placeholder="300"
										value={pageCount}
									/>
									<ReadingProgressField
										id="pages-read"
										label="Pages read"
										onChange={(event) =>
											setPagesRead(
												parsePageValue(
													event.target.value,
												),
											)
										}
										onFocus={(event) =>
											event.currentTarget.select()
										}
										placeholder="0"
										value={pagesRead}
									/>
								</div>
							</ReadingProgressSection>
						)}

						{tracksEpisodes && (
							<TvSeasonProgress
								onChange={handleSeasonWatchChange}
								seasons={seasonList}
								watched={
									effectiveEpisodesWatchedBySeason ??
									seasonList.map(() => 0)
								}
							/>
						)}
					</div>
				</div>
			</div>

			<footer className="shrink-0 px-4 pt-2 pb-4 sm:px-6">
				<Toolbar
					aria-label="Actions"
					className="flex items-center justify-between gap-3 border-0 bg-transparent p-0"
					onKeyDown={handleActionsKeyDown}
				>
					<ToolbarGroup className="flex items-center gap-2">
						{onDelete && (
							<ToolbarButton
								render={
									<Button
										disabled={isSubmitting}
										onClick={onDelete}
										variant="destructive"
									>
										{isDeleting ? (
											<SpinnerIcon className="size-4 animate-spin" />
										) : (
											<TrashSimpleIcon
												className="size-3.5"
												weight="bold"
											/>
										)}
										{isDeleting
											? "Deleting…"
											: (deleteLabel ?? "Delete")}
									</Button>
								}
							/>
						)}
					</ToolbarGroup>
					<ToolbarGroup className="flex items-center gap-2">
						<ToolbarButton
							render={
								<Button
									disabled={isSubmitting}
									onClick={() => onOpenChange(false)}
									ref={cancelRef}
									variant="outline"
								>
									Cancel
								</Button>
							}
						/>
						<ToolbarButton
							render={
								<Button
									disabled={isSubmitting || !canSubmit}
									ref={saveRef}
									type="submit"
								>
									{isSubmitting ? (
										<>
											<SpinnerIcon className="size-4 animate-spin" />
											{submittingLabel}
										</>
									) : (
										submitLabel
									)}
								</Button>
							}
						/>
					</ToolbarGroup>
				</Toolbar>
			</footer>
		</form>
	);
}

function MediaLogPoster({
	imageUrl,
	title,
}: {
	imageUrl?: string | null;
	title: string;
}) {
	return (
		<div className="aspect-2/3 w-full overflow-hidden rounded-md bg-secondary">
			{imageUrl ? (
				<Image
					alt={title}
					className="h-full w-full object-cover"
					height={288}
					src={imageUrl}
					width={192}
				/>
			) : (
				<div className="flex h-full w-full items-center justify-center">
					<span className="text-3xl text-muted-foreground/40">
						{title.charAt(0).toUpperCase()}
					</span>
				</div>
			)}
		</div>
	);
}

function MediaLogDialogHeader({
	creator,
	mediaType,
	releaseYear,
	statusNote,
	title,
}: {
	creator?: string | null;
	mediaType: MediaType;
	releaseYear?: number | null;
	statusNote?: string;
	title: string;
}) {
	const showYear = shouldShowReleaseYear(mediaType) && releaseYear != null;

	return (
		<header className="flex flex-col gap-2 pr-10">
			<h2 className="display-serif line-clamp-2 text-3xl leading-tight text-foreground sm:text-4xl">
				{title}
			</h2>

			{(showYear || creator) && (
				<p className="meta-mono flex flex-wrap items-center gap-2">
					{showYear && (
						<span className="rounded-full bg-secondary/60 px-2 py-1 tabular-nums">
							{releaseYear}
						</span>
					)}
					{creator && (
						<span className="text-foreground">
							{creatorPhrase(mediaType, creator)}
						</span>
					)}
				</p>
			)}

			{statusNote && <p className="body-mono">{statusNote}</p>}
		</header>
	);
}

function MediaLogStatusList({
	disabled,
	mediaType,
	onChange,
	onKeyDown,
	ref,
	value,
}: {
	disabled?: boolean;
	mediaType: MediaType;
	onChange: (status: LogStatus) => void;
	onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
	ref?: Ref<HTMLDivElement>;
	value: LogStatus | null;
}) {
	const [controller] = useState(() =>
		createRadioGroupController<LogStatus>(),
	);

	// The dialog body mounts on every open, so this lands on the checked
	// status (or the first one) right as the dialog appears.
	useEffect(() => {
		controller.focus();
	}, [controller]);

	return (
		<RadioGroup
			aria-label="Status"
			className="grid grid-cols-3 gap-2"
			controller={controller}
			disabled={disabled}
			loop={false}
			onKeyDown={onKeyDown}
			ref={ref}
			value={value}
			onValueChange={(next) => {
				if (next) {
					onChange(next);
				}
			}}
		>
			{statusOrderByMediaType[mediaType].map((status) => {
				const StatusIcon = getStatusIcon(status);

				return (
					<Radio
						key={status}
						render={(props, state) => (
							<button
								{...props}
								className={cn(
									"flex h-20 w-full flex-col items-center justify-center gap-2 rounded-lg border bg-transparent px-2 text-center",
									state.checked
										? "border-transparent bg-primary text-primary-foreground"
										: "border-border text-muted-foreground fine-hover:hover:bg-secondary fine-hover:hover:text-foreground",
								)}
								type="button"
							>
								<StatusIcon
									className="size-5 shrink-0"
									weight={state.checked ? "fill" : "regular"}
								/>
								<span className="label-mono">
									{statusLabel(status, mediaType)}
								</span>
							</button>
						)}
						value={status}
					/>
				);
			})}
		</RadioGroup>
	);
}

function ReadingProgressField({
	id,
	label,
	onChange,
	onFocus,
	placeholder,
	value,
}: {
	id: string;
	label: string;
	placeholder: string;
	value: number | undefined;
	onChange: (event: ChangeEvent<HTMLInputElement>) => void;
	onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
}) {
	return (
		<div className="flex flex-col items-start gap-2">
			<label className="section-label" htmlFor={id}>
				{label}
			</label>
			<Input
				className="bg-input/40 px-3 text-sm tabular-nums"
				id={id}
				inputMode="numeric"
				onChange={onChange}
				onFocus={onFocus}
				placeholder={placeholder}
				type="text"
				value={value === undefined ? "" : String(value)}
			/>
		</div>
	);
}

function ReadingProgressSection({
	children,
	error,
	progressPercent,
}: {
	children: ReactNode;
	error?: string;
	progressPercent?: number;
}) {
	return (
		<div className="space-y-3">
			<h3 className="display-serif text-lg text-foreground">
				Reading progress
			</h3>
			{children}
			{error && <p className="meta-mono text-destructive">{error}</p>}
			{progressPercent !== undefined && (
				<div className="flex w-full items-center gap-2">
					<Progress
						aria-label={`Reading progress ${progressPercent}%`}
						className="min-w-0 flex-1"
						value={progressPercent}
					/>
					<span className="meta-mono shrink-0 tabular-nums">
						{progressPercent}%
					</span>
				</div>
			)}
		</div>
	);
}

function parsePageValue(value: string): number | undefined {
	const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
	if (digits === "") return undefined;
	return parseInt(digits, 10);
}
