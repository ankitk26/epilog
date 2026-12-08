import { useMediaFilters } from "@/hooks/use-media-filters";
import MediaBookLogLoadingState from "./media-book-log-loading-state";
import MediaGridLoadingState from "./media-grid-loading-state";
import MediaListLoadingState from "./media-list-loading-state";
import MovieCalendarLoadingState from "./media-movie-calendar-loading-state";

export default function MediaViewLoadingState() {
	const { view } = useMediaFilters();

	if (view === "calendar") {
		return <MovieCalendarLoadingState />;
	}

	if (view === "log") {
		return <MediaBookLogLoadingState />;
	}

	if (view === "grid") {
		return <MediaGridLoadingState />;
	}

	return <MediaListLoadingState />;
}
