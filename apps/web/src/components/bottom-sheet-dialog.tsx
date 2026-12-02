import { XIcon } from "@phosphor-icons/react";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
} from "@ui-sdk/react/dialog";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/button";
import { cn } from "@/lib/utils";

type BottomSheetDialogContentProps = Omit<
	ComponentProps<typeof DialogContent>,
	"className" | "children"
> & {
	children?: ReactNode;
	className?: string;
	showCloseButton?: boolean;
};

function BottomSheetDialogContent({
	className,
	children,
	showCloseButton = false,
	...props
}: BottomSheetDialogContentProps) {
	return (
		<>
			<DialogBackdrop className="bg-black/40 backdrop-blur-sm" />
			<DialogContent
				className={cn(
					"safe-area-bottom top-auto right-0 bottom-0 left-0 m-0 flex max-h-[85dvh] max-w-full translate-x-0 translate-y-0 flex-col overflow-hidden rounded-none border border-b-0 border-border p-0 shadow-lg sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2",
					className,
				)}
				{...props}
			>
				{showCloseButton && (
					<DialogClose
						aria-label="Close"
						render={
							<Button
								className="absolute top-4 right-4 bg-secondary"
								size="icon-sm"
								variant="ghost"
							/>
						}
					>
						<XIcon aria-hidden="true" />
					</DialogClose>
				)}
				{children}
			</DialogContent>
		</>
	);
}

export { BottomSheetDialogContent, Dialog, DialogClose };
