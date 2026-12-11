import { CheckCircleIcon } from "@phosphor-icons/react";
import { Image } from "@unpic/react";
import { useState, type ReactNode } from "react";
import { Progress } from "@/components/progress";
import { shouldShowReleaseYear } from "@/lib/media-labels";
import { cn } from "@/lib/utils";
import type { MediaType } from "@/types";
import MediaTypeIcon from "./media-type-icon";

export type MediaCardMedia = {
	imageUrl: string | undefined | null;
	name: string;
	releaseYear: number | null;
	creator?: string | null;
	secondaryText?: string | null;
	type: MediaType;
};

export type MediaCardProgressData = {
	percent: number;
};

type MediaCardLayoutProps = {
	children?: ReactNode;
	footer?: ReactNode;
	media: MediaCardMedia;
	onClick?: () => void;
};

function Root({
	children,
	className,
	onClick,
}: {
	children: ReactNode;
	className: string;
	onClick?: () => void;
}) {
	return (
		<div
			className={cn(
				className,
				onClick &&
					"cursor-pointer focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none",
			)}
			onClick={onClick}
			role={onClick ? "button" : undefined}
		>
			{children}
		</div>
	);
}

function Poster({
	fallbackIconClassName,
	media,
	className,
	size,
}: {
	fallbackIconClassName: string;
	media: MediaCardMedia;
	className: string;
	size: { height: number; width: number };
}) {
	const [imageFailed, setImageFailed] = useState(false);

	return (
		<div className={className}>
			{media.imageUrl && !imageFailed ? (
				<Image
					alt={media.name}
					className="h-full w-full object-cover object-top"
					height={size.height}
					onError={() => setImageFailed(true)}
					src={media.imageUrl}
					width={size.width}
				/>
			) : (
				<div className="flex h-full w-full items-center justify-center bg-secondary">
					<MediaTypeIcon
						className={fallbackIconClassName}
						type={media.type}
					/>
				</div>
			)}
		</div>
	);
}

function Title({
	className,
	media,
}: {
	className: string;
	media: MediaCardMedia;
}) {
	return <h4 className={className}>{media.name || "Untitled"}</h4>;
}

function Secondary({ media }: { media: MediaCardMedia }) {
	const text = media.secondaryText ?? media.creator;
	if (!text) return null;

	return <p className="meta-mono line-clamp-1">{text}</p>;
}

function ReleaseYear({ media }: { media: MediaCardMedia }) {
	if (!shouldShowReleaseYear(media.type) || media.releaseYear == null) {
		return null;
	}

	return (
		<p className="meta-mono line-clamp-1 tabular-nums">
			{media.releaseYear}
		</p>
	);
}

function Footer({ children }: { children?: ReactNode }) {
	return <div className="mt-auto min-h-6">{children}</div>;
}

function ProgressMeter({ progress }: { progress: MediaCardProgressData }) {
	return (
		<div className="flex items-center gap-2">
			<Progress
				aria-label={`Reading progress ${progress.percent}%`}
				className="min-w-0 flex-1 [&_[data-slot=progress-track]]:h-1 [&_[data-slot=progress-track]]:rounded-full [&_[data-slot=progress-track]]:bg-secondary"
				value={progress.percent}
			/>
			<span className="meta-mono shrink-0 tabular-nums">
				{progress.percent}%
			</span>
		</div>
	);
}

function ProgressFooter({
	progress,
}: {
	progress?: MediaCardProgressData | null;
}) {
	if (!progress) return null;

	return (
		<Footer>
			<ProgressMeter progress={progress} />
		</Footer>
	);
}

function LoggedBadge() {
	return (
		<span className="label-mono inline-flex items-center gap-1.5 text-primary">
			<CheckCircleIcon className="size-3" weight="fill" />
			In library
		</span>
	);
}

function Grid({ children, footer, media, onClick }: MediaCardLayoutProps) {
	return (
		<Root className="flex h-full w-full flex-col" onClick={onClick}>
			<Poster
				fallbackIconClassName="size-12 text-muted-foreground/40"
				media={media}
				className="relative aspect-2/3 overflow-hidden rounded-md bg-secondary"
				size={{ height: 396, width: 264 }}
			/>
			<div className="flex flex-1 flex-col gap-1 pt-3">
				<Title
					className="line-clamp-2 text-xs leading-snug font-medium text-foreground"
					media={media}
				/>
				<Secondary media={media} />
				<ReleaseYear media={media} />
				{children}
				{footer}
			</div>
		</Root>
	);
}

function List({ children, footer, media, onClick }: MediaCardLayoutProps) {
	return (
		<Root className="flex items-center gap-4 sm:gap-6" onClick={onClick}>
			<Poster
				fallbackIconClassName="size-5 text-muted-foreground/40"
				media={media}
				className="aspect-[2/3] w-20 flex-shrink-0 overflow-hidden rounded-md bg-secondary sm:w-24"
				size={{ height: 132, width: 88 }}
			/>
			<div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3">
				<Title
					className="display-serif line-clamp-2 text-xl leading-tight text-foreground sm:text-2xl"
					media={media}
				/>
				<Secondary media={media} />
				<ReleaseYear media={media} />
				{children}
				{footer}
			</div>
		</Root>
	);
}

function Cover({ media, onClick }: MediaCardLayoutProps) {
	return (
		<Root className="w-full" onClick={onClick}>
			<Poster
				fallbackIconClassName="size-8 text-muted-foreground/40"
				media={media}
				className="relative aspect-2/3 w-full overflow-hidden rounded-md bg-secondary"
				size={{ height: 396, width: 264 }}
			/>
		</Root>
	);
}

const MediaCard = {
	Cover,
	Footer,
	Grid,
	List,
	LoggedBadge,
	Progress: ProgressMeter,
	ProgressFooter,
};

export default MediaCard;
export {
	Cover as MediaCardCover,
	Footer as MediaCardFooter,
	Grid as MediaCardGrid,
	List as MediaCardList,
	LoggedBadge as MediaCardLoggedBadge,
	ProgressFooter as MediaCardProgressFooter,
	ProgressMeter as MediaCardProgress,
};
