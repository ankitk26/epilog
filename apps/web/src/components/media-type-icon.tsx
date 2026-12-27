import {
	BookIcon,
	BooksIcon,
	FilmSlateIcon,
	MonitorPlayIcon,
	OnigiriIcon,
} from "@phosphor-icons/react";
import type { IconProps } from "@phosphor-icons/react";
import type { MediaType } from "@/types";

export default function MediaTypeIcon({
	type,
	...props
}: {
	type: MediaType;
} & IconProps) {
	if (type === "book") {
		return <BookIcon {...props} />;
	}

	if (type === "manga") {
		return <BooksIcon {...props} />;
	}

	if (type === "movie") {
		return <FilmSlateIcon {...props} />;
	}

	if (type === "anime") {
		return <OnigiriIcon {...props} />;
	}

	return <MonitorPlayIcon {...props} />;
}
