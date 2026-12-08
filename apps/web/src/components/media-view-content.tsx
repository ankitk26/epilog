import { useMediaFilters } from "@/hooks/use-media-filters";
import BookLogMonthGrid from "./book-log-month-grid";
import MediaListStatusGroups from "./media-list-status-groups";
import MovieCalendarMonthGrid from "./movie-calendar-month-grid";

export default function MediaViewContent() {
	const { view } = useMediaFilters();

	if (view === "calendar") {
		return (
			<div className="flex h-full flex-col">
				<MovieCalendarMonthGrid />
			</div>
		);
	}

	if (view === "log") {
		return (
			<div className="flex h-full flex-col">
				<BookLogMonthGrid />
			</div>
		);
	}

	return <MediaListStatusGroups />;
}
