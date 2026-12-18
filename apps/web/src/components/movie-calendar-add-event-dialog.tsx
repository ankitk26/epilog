import { ArrowLeftIcon, SpinnerIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/react/dialog";
import { SubmitEvent, useEffect, useState, type ReactElement } from "react";
import { searchTmdbMoviesAndTv } from "@/actions/search-tmdb-movies-and-tv";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { useFullSheet } from "@/hooks/use-full-sheet";
import { cn } from "@/lib/utils";
import MovieCalendarSearchResultRow from "./movie-calendar-search-result-row";

type Props = {
	children?: ReactElement;
	day: number;
	month: number;
	year: number;
	// Present when the dialog was opened from a day's details view; the
	// button returns there instead of closing outright.
	onBack?: () => void;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
};

export default function MovieCalendarAddEventDialog({
	children,
	day,
	month,
	year,
	onBack,
	open: controlledOpen,
	onOpenChange,
}: Props) {
	const [internalOpen, setInternalOpen] = useState(false);
	const isOpen = controlledOpen ?? internalOpen;
	const { isFull, ref: sheetRef } = useFullSheet(isOpen);
	const setIsOpen = (value: boolean) => {
		if (onOpenChange) {
			onOpenChange(value);
		} else {
			setInternalOpen(value);
		}
	};
	const [query, setQuery] = useState("");
	const [isFormSubmitted, setIsFormSubmitted] = useState(false);

	const { data: movieSearchResults, isFetching } = useQuery({
		queryKey: ["search", "media-content", "movie", query],
		queryFn: async () =>
			await searchTmdbMoviesAndTv({
				data: { searchQuery: query, mediaType: "movie" },
			}),
		enabled: query.length !== 0 && isFormSubmitted,
		refetchOnWindowFocus: false,
	});

	useEffect(() => {
		if (!isOpen) {
			setQuery("");
			setIsFormSubmitted(false);
		}
	}, [isOpen]);

	function handleQuerySubmit(e: SubmitEvent) {
		e.preventDefault();
		e.stopPropagation();
		setIsFormSubmitted(true);
	}

	return (
		<Dialog open={isOpen} onOpenChange={setIsOpen}>
			{children && <DialogTrigger render={children} />}
			<DialogBackdrop className="backdrop-blur-sm" />
			<DialogContent
				ref={sheetRef}
				className={cn(
					"flex h-auto max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-6 overflow-hidden rounded-b-none border-0 bg-background p-6 text-sm text-popover-foreground sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:h-auto sm:max-h-[80dvh] sm:w-auto sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:border-border sm:bg-popover",
					isFull ? "rounded-none" : "rounded-t-2xl",
				)}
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

				<div
					className={cn(
						"flex flex-col gap-2 pb-2",
						// The back arrow floats above the header, so the
						// title clears it instead of hugging it.
						onBack && "pt-8",
					)}
				>
					<DialogTitle className="text-lg tracking-tight">
						Add movie
					</DialogTitle>
					<p className="text-xs text-muted-foreground">
						Search for a movie to add to your calendar.
					</p>
				</div>
				<div className="flex min-h-0 flex-1 flex-col gap-4">
					<form
						className="flex flex-col gap-3 sm:flex-row sm:items-center"
						onSubmit={handleQuerySubmit}
					>
						<Input
							onChange={(e) => {
								setQuery(e.target.value);
								setIsFormSubmitted(false);
							}}
							placeholder="Search movie"
							value={query}
							// A standalone search box follows the app's pill
							// search-field language, not the compact form
							// field default.
							className="flex-1 rounded-full border-transparent bg-input/60 px-4"
						/>
						<Button
							className="w-full sm:w-auto"
							disabled={!query || isFetching}
							type="submit"
						>
							{isFetching ? (
								<>
									<SpinnerIcon className="size-3.5 animate-spin" />
									Searching…
								</>
							) : (
								"Search"
							)}
						</Button>
					</form>
					<div className="min-h-0 flex-1 overflow-y-auto pt-1 pr-1">
						{isFetching && (
							<div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
								<SpinnerIcon className="size-4 animate-spin" />
								<span className="text-sm">Searching…</span>
							</div>
						)}
						{!isFetching && movieSearchResults && (
							<div className="flex flex-col gap-1">
								{movieSearchResults.data.length === 0 && (
									<p className="py-8 text-center text-sm text-muted-foreground">
										No results found.
									</p>
								)}
								{movieSearchResults.data.map((media) => (
									<MovieCalendarSearchResultRow
										key={media.sourceId}
										media={media}
										day={day}
										month={month}
										year={year}
										closeDialog={() => setIsOpen(false)}
									/>
								))}
							</div>
						)}
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
