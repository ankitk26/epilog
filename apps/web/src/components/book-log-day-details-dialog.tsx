import { XIcon } from "@phosphor-icons/react";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Image } from "@unpic/react";
import { Button } from "@/components/button";
import { cn } from "@/lib/utils";
import type { ReadingLogEntry } from "@/types/reading-log-entry";

type Props = {
	dateKey: string | null;
	entries: ReadingLogEntry[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

const formatDate = (dateKey: string) =>
	new Intl.DateTimeFormat("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
	}).format(
		new Date(
			Number(dateKey.slice(0, 4)),
			Number(dateKey.slice(4, 6)) - 1,
			Number(dateKey.slice(6, 8)),
		),
	);

// A dialog that is a bottom sheet on mobile and a centered modal on sm:.
// No height of its own: the panel grows with its content.
const dialogContentClass =
	"top-auto right-0 bottom-0 left-0 m-0 flex translate-x-0 translate-y-0 flex-col rounded-none border border-b-0 border-border sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl";

export default function BookLogDayDetailsDialog({
	dateKey,
	entries,
	open,
	onOpenChange,
}: Props) {
	if (!dateKey) {
		return null;
	}

	const totalPages = entries.reduce((sum, entry) => sum + entry.pages, 0);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogBackdrop className="bg-black/40 backdrop-blur-sm" />
			<DialogContent
				className={cn(dialogContentClass, "gap-6 p-6")}
				style={{
					paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
				}}
			>
				<DialogClose
					aria-label="Close"
					className="absolute top-4 right-4 z-20"
					render={
						<Button
							className="bg-secondary"
							size="icon-sm"
							variant="ghost"
						/>
					}
				>
					<XIcon aria-hidden="true" />
				</DialogClose>

				<header className="pr-10">
					<DialogTitle className="text-xl leading-tight font-normal tracking-tight text-foreground">
						{formatDate(dateKey)}
					</DialogTitle>
					<DialogDescription className="text-sm text-muted-foreground">
						{entries.length > 0
							? `${entries.length} ${entries.length === 1 ? "book" : "books"}, ${totalPages} ${totalPages === 1 ? "page" : "pages"} read`
							: "No reading logged"}
					</DialogDescription>
				</header>

				{entries.length > 0 && (
					<ul className="flex flex-col gap-2">
						{entries.map((entry) => (
							<li
								className="flex items-center gap-3 rounded-lg bg-secondary/40 p-2"
								key={entry.readingLogId}
							>
								<div className="aspect-2/3 w-11 shrink-0 overflow-hidden rounded-md bg-secondary">
									{entry.image ? (
										<Image
											alt={entry.name}
											className="h-full w-full object-cover"
											height={99}
											src={entry.image}
											width={66}
										/>
									) : (
										<div className="flex h-full w-full items-center justify-center">
											<span className="text-xs text-muted-foreground/50">
												{entry.name
													.charAt(0)
													.toUpperCase()}
											</span>
										</div>
									)}
								</div>

								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-medium text-foreground">
										{entry.name}
									</p>
									{entry.creator && (
										<p className="truncate text-xs text-muted-foreground">
											{entry.creator}
										</p>
									)}
								</div>

								<span className="shrink-0 rounded-full bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground tabular-nums">
									{entry.pages}{" "}
									{entry.pages === 1 ? "page" : "pages"}
								</span>
							</li>
						))}
					</ul>
				)}
			</DialogContent>
		</Dialog>
	);
}
