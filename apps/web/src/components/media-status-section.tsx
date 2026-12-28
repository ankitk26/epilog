import type { api } from "@convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { useDialogHistory } from "@/hooks/use-dialog-history";
import { useMediaFilters } from "@/hooks/use-media-filters";
import { useIsMobile } from "@/hooks/use-mobile";
import { getBookProgress } from "@/lib/book-progress";
import { toMediaCardMedia } from "@/lib/build-media-card-media";
import MediaCard from "./media-card";
import MediaLogDetailsDialog from "./media-log-details-dialog";

type Props = {
	logs: FunctionReturnType<typeof api.logs.all>;
	section: {
		title: string;
		status: string;
	};
};

export default function MediaSectionByStatus(props: Props) {
	const { view } = useMediaFilters();
	const isMobile = useIsMobile();
	// On mobile the grid view is a covers-only wall; the labeled grid
	// needs the width of a desktop screen.
	const isCoverGrid = isMobile && view === "grid";

	const [selectedLog, setSelectedLog] = useState<
		FunctionReturnType<typeof api.logs.all>[0] | null
	>(null);

	useDialogHistory(!!selectedLog, () => setSelectedLog(null), "log-details");

	// Empty sections hide themselves; the list-level empty state with a
	// CTA covers the "nothing tracked yet" case.
	if (props.logs.length === 0) {
		return null;
	}

	return (
		<section>
			<div
				className={
					isCoverGrid
						? "grid grid-cols-3 items-start gap-4"
						: view === "list"
							? "flex flex-col gap-4 sm:gap-8"
							: "grid auto-rows-max grid-cols-2 items-start gap-8 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] lg:gap-8"
				}
			>
				{props.logs.map((log) => {
					const progress = getBookProgress(log);

					return isCoverGrid ? (
						<MediaCard.Cover
							key={log._id}
							media={toMediaCardMedia(log)}
							onClick={() => setSelectedLog(log)}
						/>
					) : view === "list" ? (
						<MediaCard.List
							key={log._id}
							media={toMediaCardMedia(log)}
							onClick={() => setSelectedLog(log)}
							footer={
								<MediaCard.ProgressFooter progress={progress} />
							}
						/>
					) : (
						<MediaCard.Grid
							key={log._id}
							media={toMediaCardMedia(log)}
							onClick={() => setSelectedLog(log)}
							footer={
								<MediaCard.ProgressFooter progress={progress} />
							}
						/>
					);
				})}
			</div>

			<MediaLogDetailsDialog
				log={selectedLog}
				open={!!selectedLog}
				onOpenChange={(open) => {
					if (!open) setSelectedLog(null);
				}}
			/>
		</section>
	);
}
