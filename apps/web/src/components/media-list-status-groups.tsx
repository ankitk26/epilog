import { convexQuery } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Button } from "@/components/button";
import MediaTypeIcon from "@/components/media-type-icon";
import { useSearchSheet } from "@/components/search-sheet";
import { useMediaFilters } from "@/hooks/use-media-filters";
import { statusLabel } from "@/lib/media-labels";
import { statusesByMediaType } from "@/types";
import MediaStatusSection from "./media-status-section";

export default function MediaListStatusGroups() {
	const { type: mediaType, status: statusFilter } = useMediaFilters();
	const { open: openSearch } = useSearchSheet();

	const { data: logs } = useSuspenseQuery(convexQuery(api.logs.all, {}));

	// logs filtered by media type
	const logsFilteredByMediaType = useMemo(
		() => logs.filter((log) => log.metadata.type === mediaType),
		[logs, mediaType],
	);

	const sections = statusesByMediaType[mediaType]
		.filter((status) => !statusFilter || status === statusFilter)
		.map((status) => ({
			title: statusLabel(status, mediaType),
			status,
			logs: logsFilteredByMediaType.filter(
				(log) => log.status === status,
			),
		}))
		// Empty status groups hide themselves instead of showing a bare
		// "nothing here" line per section.
		.filter((section) => section.logs.length > 0);

	// Nothing is tracked (or the filtered status is empty): the user can
	// add titles from the search sheet, so that is the CTA.
	if (sections.length === 0) {
		return (
			<div className="flex flex-col items-center gap-3 py-14 text-center">
				<MediaTypeIcon
					className="size-7 text-muted-foreground/60"
					type={mediaType}
				/>
				<p className="text-lg font-normal text-foreground">
					Nothing here yet
				</p>
				<p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
					Search the catalog to add titles.
				</p>
				<Button className="mt-2" onClick={openSearch}>
					Search the catalog
				</Button>
			</div>
		);
	}

	return (
		<div className="space-y-8">
			{sections.map((section) => {
				return (
					<MediaStatusSection
						key={section.status}
						logs={section.logs}
						section={section}
					/>
				);
			})}
		</div>
	);
}
