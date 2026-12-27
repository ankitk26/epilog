import { CircleNotchIcon } from "@phosphor-icons/react";
import { Button as ButtonPrimitive } from "@ui-sdk/react/button";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const base =
	"group/button relative inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding font-mono text-xs font-medium tracking-[0.08em] uppercase whitespace-nowrap outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const variants = {
	default: "bg-primary text-primary-foreground hover:bg-primary/85",
	outline:
		"border-border bg-background hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground dark:bg-transparent dark:hover:bg-input/30",
	secondary:
		"bg-secondary text-secondary-foreground hover:bg-secondary/80 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
	ghost: "hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground dark:hover:bg-accent/60",
	destructive:
		"bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
	link: "text-primary underline-offset-4 hover:underline",
};

const sizes = {
	default:
		"h-8 gap-2 px-3 has-data-[icon=inline-start]:pr-3 has-data-[icon=inline-start]:pl-3",
	xs: "h-6 gap-1 px-2 text-[0.625rem] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
	sm: "h-7 gap-1 px-3 text-[0.625rem] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
	lg: "h-10 gap-2 px-4 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
	icon: "size-8",
	"icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
	"icon-sm": "size-7",
	"icon-lg": "size-9",
};

type ButtonVariant = keyof typeof variants;
type ButtonSize = keyof typeof sizes;

type ButtonProps = Omit<ComponentProps<typeof ButtonPrimitive>, "children"> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
	/**
	 * Replaces the content with a centered spinner while pending. The label
	 * stays rendered (hidden) so the button keeps its width.
	 */
	loading?: boolean;
	children?: ReactNode;
};

function Button({
	className,
	variant = "default",
	size = "default",
	loading = false,
	children,
	disabled,
	...props
}: ButtonProps) {
	return (
		<ButtonPrimitive
			className={cn(base, variants[variant], sizes[size], className)}
			disabled={disabled || loading}
			{...props}
		>
			{loading ? (
				<>
					<span aria-hidden className="invisible contents">
						{children}
					</span>
					<CircleNotchIcon className="absolute inset-0 m-auto animate-spin" />
				</>
			) : (
				children
			)}
		</ButtonPrimitive>
	);
}

export { Button };
