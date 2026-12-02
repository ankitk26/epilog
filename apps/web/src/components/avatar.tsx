import {
	Avatar as AvatarPrimitive,
	AvatarFallback as AvatarFallbackPrimitive,
	AvatarImage as AvatarImagePrimitive,
} from "@ui-sdk/react/avatar";
import type { ComponentProps, ElementType } from "react";
import { cn } from "@/lib/utils";

type PrimitiveProps<T extends ElementType> = Omit<
	ComponentProps<T>,
	"className"
> & {
	className?: string;
};

const Avatar = ({
	className,
	...props
}: PrimitiveProps<typeof AvatarPrimitive>) => (
	<AvatarPrimitive
		className={cn(
			"group/avatar relative flex size-8 shrink-0 rounded-md select-none after:absolute after:inset-0 after:rounded-md after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten",
			className,
		)}
		{...props}
	/>
);

const AvatarImage = ({
	className,
	...props
}: PrimitiveProps<typeof AvatarImagePrimitive>) => (
	<AvatarImagePrimitive
		className={cn(
			"aspect-square size-full rounded-md object-cover",
			className,
		)}
		{...props}
	/>
);

const AvatarFallback = ({
	className,
	...props
}: PrimitiveProps<typeof AvatarFallbackPrimitive>) => (
	<AvatarFallbackPrimitive
		className={cn(
			"flex size-full items-center justify-center rounded-md bg-muted text-sm text-muted-foreground",
			className,
		)}
		{...props}
	/>
);

export { Avatar, AvatarFallback, AvatarImage };
