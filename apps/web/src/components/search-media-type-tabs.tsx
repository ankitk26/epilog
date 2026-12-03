import { Button } from "@/components/button";
import { Skeleton } from "@/components/skeleton";
import { useProfileMediaTypes } from "@/hooks/use-profile-media-types";
import type { MediaType } from "@/types";

type Props = {
	onChange: (type: MediaType) => void;
	value: MediaType;
};

export default function SearchMediaTypeTabs({ onChange, value }: Props) {
	const { enabled: enabledMediaTypes, isReady } = useProfileMediaTypes();

	const mediaType = value;

	const options: { value: typeof mediaType; label: string }[] = [
		{ value: "movie", label: "Movies" },
		{ value: "tv", label: "TV" },
		{ value: "anime", label: "Anime" },
		{ value: "book", label: "Books" },
		{ value: "manga", label: "Manga" },
	];

	return (
		<div className="flex items-center gap-2 sm:flex-wrap">
			{!isReady
				? Array.from({ length: 5 }).map((_, index) => (
						<Skeleton
							className="h-6 flex-1 rounded-2xl sm:w-16 sm:flex-none"
							key={`search-tab-skeleton-${index}`}
						/>
					))
				: options
						.filter((option) =>
							enabledMediaTypes.includes(option.value),
						)
						.map((option) => {
							const isActive = mediaType === option.value;
							return (
								<Button
									className="flex-1 sm:flex-none"
									key={option.value}
									onClick={() => onChange(option.value)}
									size="xs"
									type="button"
									variant={isActive ? "default" : "outline"}
								>
									{option.label}
								</Button>
							);
						})}
		</div>
	);
}
