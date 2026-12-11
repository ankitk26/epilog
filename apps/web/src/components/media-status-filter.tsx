import { convexQuery } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { useMemo } from "react";
import { Button } from "@/components/button";
import { useMediaFilters } from "@/hooks/use-media-filters";
import { statusLabel } from "@/lib/media-labels";
import { cn } from "@/lib/utils";
import { statusOrderByMediaType } from "@/types";
import type { LogStatus } from "@/types";

export default function MediaStatusFilter() {
	const { type: mediaType, status, view, setStatus } = useMediaFilters();

	const { data: logs } = useSuspenseQuery(convexQuery(api.logs.all, {}));

	// Calendar shows movie events and the reading log shows daily page
	// sessions rather than status groups.
	if (view === "calendar" || view === "log") {
		return null;
	}

	const logsForType = useMemo(
		() => logs.filter((log) => log.metadata.type === mediaType),
		[logs, mediaType],
	);

	const items: {
		status: LogStatus;
		label: string;
		count: number;
	}[] = statusOrderByMediaType[mediaType].map((statusOption) => ({
		status: statusOption,
		label: statusLabel(statusOption, mediaType),
		count: logsForType.filter((log) => log.status === statusOption).length,
	}));

	const activeItem = items.find((item) => item.status === status) ?? items[0];

	return (
		<>
			<SegmentedControl
				aria-label="Filter by status"
				className="hidden max-w-full gap-1 overflow-x-auto border-0 bg-transparent p-0 [--ui-background:var(--primary)] [--ui-foreground:var(--foreground)] [--ui-muted-foreground:var(--muted-foreground)] sm:inline-flex"
				value={status}
				onValueChange={(next) => {
					if (next) {
						setStatus(next);
					}
				}}
			>
				<SegmentedControlIndicator className="rounded-full transition-[top,left,width,height] duration-200 ease-out data-[activation-direction=none]:transition-none" />
				{items.map((item) => {
					const isActive = status === item.status;
					return (
						<SegmentedControlItem
							className="label-mono group flex-none gap-2 rounded-full px-3 py-1.5 data-checked:text-primary-foreground"
							key={item.status}
							value={item.status}
						>
							{item.label}
							<span
								className={cn(
									"flex min-w-5 items-center justify-center rounded-full px-1 text-[0.625rem] leading-4",
									isActive
										? "bg-primary-foreground/20 text-primary-foreground"
										: "bg-secondary text-muted-foreground fine-hover:group-hover:text-foreground",
								)}
							>
								{item.count}
							</span>
						</SegmentedControlItem>
					);
				})}
			</SegmentedControl>

			{/* Mobile: a single pill that opens the status dropdown. */}
			<Menu
				onAction={(action) => {
					// SAFETY: menu values are the status keys from
					// statusOrderByMediaType, so action is a LogStatus.
					setStatus(action as LogStatus);
				}}
			>
				<MenuTrigger
					render={
						<Button
							aria-label="Filter by status"
							className="sm:hidden"
							size="sm"
						/>
					}
				>
					{activeItem.label}
					<span className="flex min-w-5 items-center justify-center rounded-full bg-primary-foreground/20 px-1 text-xs leading-none text-primary-foreground">
						{activeItem.count}
					</span>
					<CaretDownIcon
						aria-hidden="true"
						className="size-3 opacity-70"
					/>
				</MenuTrigger>

				<MenuContent
					align="end"
					className="z-50 min-w-40 rounded-lg border border-border bg-popover p-1 text-popover-foreground"
				>
					{items.map((item) => {
						const isActive = status === item.status;
						return (
							<MenuItem
								className={cn(
									"flex min-h-7 cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-xs outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground",
									isActive &&
										"bg-primary text-primary-foreground data-highlighted:bg-primary data-highlighted:text-primary-foreground",
								)}
								key={item.status}
								value={item.status}
							>
								{isActive && (
									<CheckIcon
										aria-hidden="true"
										className="size-3 shrink-0"
									/>
								)}
								{item.label}
								<span
									className={cn(
										"ml-auto flex min-w-5 items-center justify-center rounded-full px-1 text-xs leading-none",
										isActive
											? "bg-primary-foreground/20 text-primary-foreground"
											: "bg-secondary text-muted-foreground",
									)}
								>
									{item.count}
								</span>
							</MenuItem>
						);
					})}
				</MenuContent>
			</Menu>
		</>
	);
}
