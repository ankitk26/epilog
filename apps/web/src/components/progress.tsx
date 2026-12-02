import {
	Progress as ProgressPrimitive,
	ProgressIndicator,
	ProgressTrack,
} from "@ui-sdk/react/progress";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type ProgressProps = Omit<
	ComponentProps<typeof ProgressPrimitive>,
	"className"
> & {
	className?: string;
};

function Progress({ className, children, ...props }: ProgressProps) {
	return (
		<ProgressPrimitive
			className={cn("relative w-full", className)}
			{...props}
		>
			{children ?? (
				<ProgressTrack className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
					<ProgressIndicator className="h-full bg-primary" />
				</ProgressTrack>
			)}
		</ProgressPrimitive>
	);
}

export { Progress };
