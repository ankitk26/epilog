import { useConvexMutation } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { ImagesIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "@ui-sdk/react/toast";
import type { FunctionReturnType } from "convex/server";
import { useState, useEffect } from "react";
import { getTmdbTvSeasons } from "@/actions/get-tmdb-tv-seasons";
import BookCoverPicker from "@/components/book-cover-picker";
import { Button } from "@/components/button";
import MediaLogDialog, {
	type MediaLogDialogValues,
} from "@/components/media-log-dialog";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { getLocalDateKey } from "@/lib/local-date-key";
import { formatLogDate, statusPhrase } from "@/lib/media-labels";
import type { LogStatus } from "@/types";

type Log = FunctionReturnType<typeof api.logs.all>[0];

type Props = {
	log: Log | null;
	// Present when the dialog opens on top of another view; the header
	// grows a back arrow that returns there.
	onBack?: () => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

function asLogStatus(status: string): LogStatus {
	// SAFETY: log statuses are constrained by the Convex schema.
	return status as LogStatus;
}

export default function MediaLogDetailsDialog({
	log,
	onBack,
	open,
	onOpenChange,
}: Props) {
	if (!log) return null;

	return (
		<MediaLogDetailsDialogContent
			key={log._id}
			log={log}
			onBack={onBack}
			open={open}
			onOpenChange={onOpenChange}
		/>
	);
}

function MediaLogDetailsDialogContent({
	log,
	onBack,
	open,
	onOpenChange,
}: {
	log: Log;
	onBack?: () => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const mediaType = log.metadata.type;
	const [view, setView] = useState<"main" | "covers">("main");
	const [customImage, setCustomImage] = useState<string | null | undefined>(
		log.customImage ?? undefined,
	);

	// Season episode counts power the tv progress view; the log's
	// saved per-season values prefill the dialog.
	const tvSeasonsQuery = useQuery({
		queryKey: ["tmdb-tv-seasons", log.metadata.sourceMediaId],
		queryFn: () =>
			getTmdbTvSeasons({
				data: { sourceMediaId: log.metadata.sourceMediaId },
			}),
		enabled: mediaType === "tv" && !!log.metadata.sourceMediaId,
	});

	// The covers picker is a nested step: hardware back returns to the
	// main view, and closing the dialog resets it so a reopen starts fresh.
	useDialogHistory(
		open && view === "covers",
		() => setView("main"),
		"log-covers",
	);
	useEffect(() => {
		if (!open && view !== "main") {
			setView("main");
		}
	}, [open, view]);

	const updateCoverMutation = useMutation({
		mutationFn: useConvexMutation(api.logs.updateCover),
		onSuccess: () => {
			toast.success("Cover updated");
			setView("main");
		},
		onError: () => toast.error("Something went wrong!"),
	});

	const handleApplyCover = (coverUrl: string | null) => {
		setCustomImage(coverUrl);
		updateCoverMutation.mutate({ logId: log._id, customImage: coverUrl });
	};

	const updateMutation = useMutation({
		mutationFn: useConvexMutation(api.logs.update),
		onSuccess: (result) => {
			if (result === "Behind history") {
				// Only the calendar can lower a position past what an
				// earlier day asserts.
				toast.error("Your reading log already shows more pages read");
				return;
			}

			toast.success("Log updated");
			onOpenChange(false);
		},
		onError: () => toast.error("Something went wrong!"),
	});

	const removeMutation = useMutation({
		mutationFn: useConvexMutation(api.logs.remove),
		onSuccess: () => {
			toast.success("Removed from library");
			onOpenChange(false);
		},
		onError: () => toast.error("Something went wrong!"),
	});

	const handleSave = (values: MediaLogDialogValues) => {
		if (!values.status) return;

		updateMutation.mutate({
			logId: log._id,
			status: values.status,
			// The daily reading log day follows the browser's local date.
			readingSession: getLocalDateKey(),
			...(values.pageCount !== undefined && {
				pageCount: values.pageCount,
			}),
			...(values.pagesRead !== undefined && {
				pagesRead: values.pagesRead,
			}),
			...(values.episodesWatchedBySeason !== undefined && {
				episodesWatchedBySeason: values.episodesWatchedBySeason,
			}),
		});
	};

	const handleDelete = () => {
		removeMutation.mutate({ logId: log._id });
	};

	const handleOpenChange = (next: boolean) => {
		// Leaving the cover picker resets the view for the next open.
		if (!next) setView("main");
		onOpenChange(next);
	};

	const isLoading = updateMutation.isPending || removeMutation.isPending;
	const posterUrl = customImage ?? log.customImage ?? log.metadata.image;
	const title = log.metadata.name || "Untitled";
	const creator = log.metadata.creator;
	const canChangeCover = mediaType === "book" && !!log.metadata.sourceMediaId;
	const statusNote = statusPhrase(
		asLogStatus(log.status),
		formatLogDate(log.updatedTime),
	);

	const coverPicker =
		view === "covers" && log.metadata.sourceMediaId ? (
			<div className="flex min-h-0 flex-1 flex-col">
				<BookCoverPicker
					active
					defaultImage={log.metadata.image}
					isApplying={updateCoverMutation.isPending}
					onApply={handleApplyCover}
					onBack={() => setView("main")}
					value={customImage ?? null}
					workId={log.metadata.sourceMediaId.split(":").pop() ?? ""}
				/>
			</div>
		) : undefined;

	return (
		<MediaLogDialog
			body={coverPicker}
			initialEpisodesWatchedBySeason={log.episodesWatchedBySeason}
			initialPageCount={log.pageCount ?? undefined}
			initialPagesRead={log.pagesRead ?? 0}
			initialStatus={asLogStatus(log.status)}
			isDeleting={removeMutation.isPending}
			isSubmitting={isLoading}
			media={{
				creator,
				imageUrl: posterUrl,
				name: title,
				releaseYear: log.metadata.releaseYear,
				type: mediaType,
			}}
			mode="edit"
			onDelete={handleDelete}
			onBack={onBack}
			onOpenChange={handleOpenChange}
			onSubmit={handleSave}
			open={open}
			posterAction={
				canChangeCover ? (
					<Button
						className="w-full"
						onClick={() => setView("covers")}
						size="sm"
						variant="secondary"
					>
						<ImagesIcon className="size-3.5" />
						Change cover
					</Button>
				) : undefined
			}
			seasons={tvSeasonsQuery.data?.seasons}
			statusNote={statusNote}
			submitLabel="Save"
			submittingLabel="Saving…"
		/>
	);
}
