import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Button } from "@/components/button";
import { useMediaFilters } from "@/hooks/use-media-filters";
import { statusLabel } from "@/lib/media-labels";
import { cn } from "@/lib/utils";
import { statusOrderByMediaType } from "@/types";
import type { LogStatus } from "@/types";

export default function MediaStatusFilter() {
	const { type: mediaType, status, view, setStatus } = useMediaFilters();

	// Calendar shows movie events and the reading log shows daily page
	// sessions rather than status groups.
	if (view === "calendar" || view === "log") {
		return null;
	}

	const items: {
		status: LogStatus;
		label: string;
	}[] = statusOrderByMediaType[mediaType].map((statusOption) => ({
		status: statusOption,
		label: statusLabel(statusOption, mediaType),
	}));

	const activeItem = items.find((item) => item.status === status) ?? items[0];

	return (
		<>
			<SegmentedControl
				aria-label="Filter by status"
				className="hidden max-w-full gap-1 overflow-x-auto border-0 bg-transparent p-0 sm:inline-flex"
				value={status}
				onValueChange={(next) => {
					if (next) {
						setStatus(next);
					}
				}}
			>
				<SegmentedControlIndicator className="rounded-full transition-[top,left,width,height] duration-200 ease-out data-[activation-direction=none]:transition-none" />
				{items.map((item) => {
					return (
						<SegmentedControlItem
							className="label-mono flex-none rounded-full px-3 py-1.5 data-checked:text-primary-foreground"
							key={item.status}
							value={item.status}
						>
							{item.label}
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
									"flex min-h-7 cursor-default items-center gap-2 rounded-md px-2 py-1 text-xs outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground",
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
							</MenuItem>
						);
					})}
				</MenuContent>
			</Menu>
		</>
	);
}
