import {
	GearIcon,
	MagnifyingGlassIcon,
	SignOutIcon,
} from "@phosphor-icons/react";
import { formatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import { Link, useNavigate } from "@tanstack/react-router";
import {
	Menu,
	MenuContent,
	MenuItem,
	MenuSeparator,
	MenuTrigger,
} from "@ui-sdk/react/menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/avatar";
import { Button } from "@/components/button";
import {
	MediaTypeNav,
	MediaTypeNavUnderline,
} from "@/components/media-type-nav-parts";
import { useSearchSheet } from "@/components/search-sheet";
import { useMediaFilters } from "@/hooks/use-media-filters";
import { useProfileMediaTypes } from "@/hooks/use-profile-media-types";
import { authClient } from "@/lib/auth-client";
import {
	defaultMediaFilters,
	transitionMediaFilterView,
	type MediaFiltersSearch,
} from "@/lib/media-filters";
import { cn } from "@/lib/utils";
import type { MediaType } from "@/types";
import { ThemeModeToggle } from "./theme-mode-toggle";

const mediaTypeLinks: Array<{ type: MediaType; label: string }> = [
	{ type: "movie", label: "Movies" },
	{ type: "tv", label: "TV Shows" },
	{ type: "anime", label: "Anime" },
	{ type: "book", label: "Books" },
	{ type: "manga", label: "Manga" },
];

export default function AppShellHeader() {
	const navigate = useNavigate();
	const { type } = useMediaFilters();
	const { enabled: enabledMediaTypes } = useProfileMediaTypes();
	const { data } = authClient.useSession();
	const { toggle: toggleSearchSheet } = useSearchSheet();

	useHotkey("Mod+K", toggleSearchSheet);

	const handleSignOut = async () => {
		await navigate({ to: "/sign-in" });
		await authClient.signOut({
			fetchOptions: {
				onSuccess: () => {
					window.location.reload();
				},
			},
		});
	};

	return (
		<header className="safe-area-top sticky top-0 z-30 bg-background/90 px-6 backdrop-blur-xl lg:px-12">
			<div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-6 lg:h-20">
				<div className="flex min-w-0 items-center gap-6">
					<Link
						className="display-serif shrink-0 text-2xl text-foreground"
						// Empty search: "/" resolves the profile's default
						// media type the same way the base URL does, instead
						// of pinning the link to the static movies default.
						search={{}}
						to="/"
					>
						epilog
					</Link>

					<MediaTypeNav
						aria-label="Media types"
						className="no-scrollbar relative hidden min-w-0 items-center gap-6 overflow-x-auto py-2 lg:flex"
						value={type}
					>
						<MediaTypeNavUnderline
							aria-hidden="true"
							className="absolute [inset-inline-start:var(--media-type-nav-underline-inline-start)] [top:calc(var(--media-type-nav-underline-top)+var(--media-type-nav-underline-height)+2px)] h-0.5 w-(--media-type-nav-underline-width) bg-foreground opacity-0 transition-[inset-inline-start,width,opacity] duration-200 ease-out data-[positioned]:opacity-100"
						/>
						{mediaTypeLinks
							.filter((item) =>
								enabledMediaTypes.includes(item.type),
							)
							.map((item) => (
								<Link
									className={cn(
										"label-mono shrink-0 no-underline hover:text-foreground",
										item.type === type
											? "text-foreground"
											: "text-muted-foreground",
									)}
									data-active={
										item.type === type ? "" : undefined
									}
									key={item.type}
									// The view travels with the type switch,
									// exactly like useMediaFilters' setType:
									// the calendar family carries over
									// (movie calendar ↔ book reading log),
									// unsupported views fall back to the
									// list, and the calendars keep their
									// browsed month while plain views drop
									// it.
									search={(prev: MediaFiltersSearch) => {
										const nextView =
											transitionMediaFilterView(
												prev.view ??
													defaultMediaFilters.view,
												item.type,
											);
										const next = {
											...prev,
											type: item.type,
											view: nextView,
										};
										if (
											nextView !== "calendar" &&
											nextView !== "log"
										) {
											delete next.month;
											delete next.year;
										}
										return next;
									}}
									to="/"
								>
									{item.label}
								</Link>
							))}
					</MediaTypeNav>
				</div>

				<div className="flex items-center gap-2 sm:gap-3">
					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									aria-label="Search library"
									onClick={toggleSearchSheet}
									size="icon"
									variant="outline"
								>
									<MagnifyingGlassIcon aria-hidden="true" />
								</Button>
							}
						/>
						<TooltipContent>
							Search library ({formatForDisplay("Mod+K")})
						</TooltipContent>
					</Tooltip>

					<ThemeModeToggle />

					<Menu
						onAction={(action) => {
							if (action === "settings") {
								void navigate({ to: "/settings" });
							} else if (action === "logout") {
								void handleSignOut();
							}
						}}
					>
						<MenuTrigger
							render={
								<Button
									aria-label="Account menu"
									className="overflow-hidden border-0 p-0"
									size="icon"
									variant="outline"
								>
									<Avatar className="p-0 after:border-0">
										<AvatarImage
											alt={data?.user.name}
											src={data?.user.image ?? ""}
										/>
										<AvatarFallback>
											{data?.user.name[0]}
										</AvatarFallback>
									</Avatar>
								</Button>
							}
						/>
						<MenuContent
							align="end"
							className="z-50 w-52 min-w-32 overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground"
						>
							<div className="px-3 py-2">
								<p className="text-sm font-medium text-foreground">
									{data?.user.name}
								</p>
								<p className="mt-1 text-xs text-muted-foreground">
									{data?.user.email}
								</p>
							</div>
							<MenuSeparator className="-mx-1 my-1 h-px bg-muted" />
							<MenuItem
								className="flex min-h-7 cursor-default items-center gap-2 rounded-sm px-2 py-2 text-xs outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
								value="settings"
							>
								<GearIcon
									className="size-4"
									aria-hidden="true"
								/>
								Settings
							</MenuItem>
							<MenuItem
								className="flex min-h-7 cursor-default items-center gap-2 rounded-sm px-2 py-2 text-xs outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
								value="logout"
							>
								<SignOutIcon
									className="size-4"
									aria-hidden="true"
								/>
								Log out
							</MenuItem>
						</MenuContent>
					</Menu>
				</div>
			</div>
		</header>
	);
}
