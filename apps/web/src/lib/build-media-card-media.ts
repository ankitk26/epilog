import type { MediaCardMedia } from "@/components/media-card";
import type { LibraryLog } from "@/lib/book-progress";

export function toMediaCardMedia(log: LibraryLog): MediaCardMedia {
	return {
		imageUrl: log.customImage ?? log.metadata.image,
		name: log.metadata.name || "Untitled",
		releaseYear: log.metadata.releaseYear,
		creator: log.metadata.creator,
		type: log.metadata.type,
	};
}
