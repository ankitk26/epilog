import { useConvexMutation, convexQuery } from "@convex-dev/react-query";
import { api } from "@convex/_generated/api";
import {
	useMutation,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/avatar";
import { Button } from "@/components/button";
import MediaTypeIcon from "@/components/media-type-icon";
import { Skeleton } from "@/components/skeleton";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { userProfileQueryOptions } from "@/queries/user-profile";
import { mediaTypes, type MediaType } from "@/types";

export const Route = createFileRoute("/_auth/settings")({
	component: SettingsPage,
});

function SettingsPage() {
	return (
		<div className="animate-reveal-fade space-y-8 lg:space-y-10">
			<div className="space-y-2">
				<p className="meta-mono">Settings</p>
				<h1 className="display-serif text-3xl text-foreground lg:text-4xl">
					Your profile
				</h1>
			</div>

			<Suspense fallback={<SettingsLoading />}>
				<AccountSection />
				<LibrarySettingsSection />
				<DefaultMediaSection />
			</Suspense>
		</div>
	);
}

function SettingsLoading() {
	return (
		<div className="space-y-8 lg:space-y-10">
			{/* Account section */}
			<div className="space-y-4">
				<Skeleton className="h-3 w-16" />
				<div className="flex items-center gap-4 rounded-2xl border border-border bg-background p-6">
					<Skeleton className="size-12 rounded-full" />
					<div className="space-y-2">
						<Skeleton className="h-4 w-32" />
						<Skeleton className="h-3 w-48" />
					</div>
				</div>
			</div>

			{/* Library section */}
			<div className="space-y-4">
				<Skeleton className="h-3 w-16" />
				<Skeleton className="h-3 w-72" />
				<div className="paper-panel rounded-2xl p-6">
					<div className="flex flex-wrap gap-2">
						{mediaTypes.map((type) => (
							<Skeleton
								className="h-7 w-24 rounded-md"
								key={type}
							/>
						))}
					</div>
					<Skeleton className="mt-4 h-3 w-64" />
				</div>
			</div>

			{/* Default media section */}
			<div className="space-y-4">
				<Skeleton className="h-3 w-16" />
				<Skeleton className="h-3 w-64" />
				<div className="paper-panel rounded-2xl p-6">
					<div className="flex flex-wrap gap-2">
						{mediaTypes.map((type) => (
							<Skeleton
								className="h-7 w-24 rounded-md"
								key={type}
							/>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}

function AccountSection() {
	const { data: session } = authClient.useSession();

	return (
		<section className="space-y-3">
			<p className="section-label">Account</p>
			<div className="paper-panel flex items-center gap-4 rounded-2xl p-6">
				<Avatar className="size-12">
					<AvatarImage
						alt={session?.user.name}
						src={session?.user.image ?? ""}
					/>
					<AvatarFallback>{session?.user.name[0]}</AvatarFallback>
				</Avatar>
				<div className="min-w-0">
					<p className="truncate text-base font-medium text-foreground">
						{session?.user.name}
					</p>
					<p className="body-mono mt-1 truncate">
						{session?.user.email}
					</p>
				</div>
			</div>
		</section>
	);
}

function DefaultMediaSection() {
	const { data: profile } = useSuspenseQuery(userProfileQueryOptions);
	const queryClient = useQueryClient();

	const applyOptimistic = (mediaType: MediaType) => {
		queryClient.setQueryData(userProfileQueryOptions.queryKey, (old) =>
			old ? { ...old, defaultMediaType: mediaType } : old,
		);
	};

	const updateMutation = useMutation({
		mutationFn: useConvexMutation(api.users.updateDefaultMediaType),
	});

	// Only enabled types are selectable — the library never opens on a
	// type its tabs don't show. A stored default whose type was later
	// disabled falls back to the first enabled type.
	const enabledTypes = mediaTypes.filter((type) =>
		profile.mediaTypes.includes(type),
	);
	const defaultType =
		profile.defaultMediaType &&
		enabledTypes.includes(profile.defaultMediaType)
			? profile.defaultMediaType
			: (enabledTypes[0] ?? mediaTypes[0]);

	return (
		<section className="space-y-3">
			<div className="space-y-1">
				<p className="section-label">Default media</p>
				<p className="body-mono max-w-md">
					The media type your library opens with. It applies when no
					media type is selected in the URL — after picking a tab,
					your last choice sticks until the app is reopened.
				</p>
			</div>

			<div className="paper-panel rounded-2xl p-6">
				<div
					className="grid grid-cols-2 gap-2 sm:grid-cols-5"
					role="radiogroup"
					aria-label="Default media type"
				>
					{enabledTypes.map((type) => {
						const isActive = type === defaultType;

						return (
							<Button
								aria-checked={isActive}
								key={type}
								onClick={() => {
									if (isActive) {
										return;
									}

									applyOptimistic(type);
									updateMutation.mutate({
										mediaType: type,
									});
								}}
								role="radio"
								size="sm"
								type="button"
								variant={isActive ? "default" : "outline"}
							>
								<MediaTypeIcon
									data-icon="inline-start"
									className={cn(
										isActive
											? "text-primary-foreground"
											: "text-muted-foreground",
									)}
									type={type}
								/>
								{mediaTypeLabels[type]}
							</Button>
						);
					})}
				</div>
			</div>
		</section>
	);
}

const mediaTypeLabels = {
	movie: "Movies",
	tv: "TV Shows",
	anime: "Anime",
	book: "Books",
	manga: "Manga",
} satisfies Record<MediaType, string>;

function LibrarySettingsSection() {
	const { data: profile } = useSuspenseQuery(userProfileQueryOptions);
	const { data: logs } = useSuspenseQuery(convexQuery(api.logs.all, {}));
	const queryClient = useQueryClient();

	// Optimistically write the new preference into the cache so navigating
	// back to the library renders the updated tabs on the first paint.
	const applyOptimistic = (nextTypes: MediaType[]) => {
		queryClient.setQueryData(userProfileQueryOptions.queryKey, (old) =>
			old ? { ...old, mediaTypes: nextTypes } : old,
		);
	};

	const updateMutation = useMutation({
		mutationFn: useConvexMutation(api.users.updateMediaTypes),
	});

	const enabledTypes = new Set<MediaType>(profile.mediaTypes);

	const toggle = (type: MediaType) => {
		const isActive = enabledTypes.has(type);

		// Keep at least one media type enabled.
		if (isActive && enabledTypes.size === 1) {
			return;
		}

		if (isActive) {
			enabledTypes.delete(type);
		} else {
			enabledTypes.add(type);
		}

		// Preserve the canonical media type order.
		const nextTypes = mediaTypes.filter((mediaType) =>
			enabledTypes.has(mediaType),
		);

		applyOptimistic(nextTypes);
		updateMutation.mutate({ mediaTypes: nextTypes });
	};

	// Titles logged under disabled types stay saved but become invisible.
	const hiddenLogCount = logs.filter(
		(log) => !enabledTypes.has(log.metadata.type),
	).length;

	return (
		<section className="space-y-3">
			<div className="space-y-1">
				<p className="section-label">Library</p>
				<p className="body-mono max-w-md">
					Choose the media types you track. They control the tabs in
					your library and search.
				</p>
			</div>

			<div className="paper-panel rounded-2xl p-6">
				<div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
					{mediaTypes.map((type) => {
						const isActive = enabledTypes.has(type);
						const isLastEnabled =
							isActive && enabledTypes.size === 1;

						return (
							<Button
								aria-pressed={isActive}
								disabled={isLastEnabled}
								key={type}
								onClick={() => toggle(type)}
								size="sm"
								type="button"
								variant={isActive ? "default" : "outline"}
							>
								<MediaTypeIcon
									data-icon="inline-start"
									className={cn(
										isActive
											? "text-primary-foreground"
											: "text-muted-foreground",
									)}
									type={type}
								/>
								{mediaTypeLabels[type]}
							</Button>
						);
					})}
				</div>

				{hiddenLogCount > 0 && (
					<p className="body-mono mt-4">
						{hiddenLogCount}{" "}
						{hiddenLogCount === 1 ? "title" : "titles"} in your
						library are hidden by this setting — nothing gets
						deleted.
					</p>
				)}
			</div>
		</section>
	);
}
